import { ApplyOptions } from '@sapphire/decorators';
import { Args, Command } from '@sapphire/framework';
import {
	ApplicationIntegrationType,
	AttachmentBuilder,
	InteractionContextType,
	Message
} from 'discord.js';
import type { MemberStatSummary } from '../../lib/analytics';
import { renderMemberStatsCard } from '../../lib/analytics';

type SendableChannel = Extract<Message['channel'], { send: unknown }>;

@ApplyOptions<Command.Options>({
	name: 'analytics-user',
	description: 'Show analytics for yourself or another member.',
	aliases: ['auser', 'astats', 'mystats']
})
export class AnalyticsUserCommand extends Command {
	public override registerApplicationCommands(registry: Command.Registry) {
		const integrationTypes: ApplicationIntegrationType[] = [
			ApplicationIntegrationType.GuildInstall,
			ApplicationIntegrationType.UserInstall
		];
		const contexts: InteractionContextType[] = [
			InteractionContextType.Guild
		];

		registry.registerChatInputCommand((builder) =>
			builder
				.setName(this.name)
				.setDescription(this.description)
				.setContexts(contexts)
				.setIntegrationTypes(integrationTypes)
				.addUserOption((option) =>
					option
						.setName('user')
						.setDescription('The user to inspect. Defaults to yourself.')
						.setRequired(false)
				)
		);
	}

	public override async chatInputRun(interaction: Command.ChatInputCommandInteraction) {
		if (!interaction.guildId) {
			return interaction.reply({ content: 'This command can only be used in a guild.', ephemeral: true });
		}

		const targetUser = interaction.options.getUser('user') ?? interaction.user;
		const days = 7;
		const summary = await this.container.analytics.getMemberSummary(interaction.guildId, targetUser.id, days);

		if (!summary) {
			return interaction.reply({ content: 'No analytics data found for that user.', ephemeral: true });
		}

		const attachments = this.buildMemberAttachments(summary, days)
			.catch((error) => {
				this.container.logger.warn('Failed to render member stats card', error);
				return [] as AttachmentBuilder[];
			});

		const files = await attachments;
		return files.length
			? interaction.reply({ files, ephemeral: true })
			: interaction.reply({ content: 'Failed to render the analytics card.', ephemeral: true });
	}

	public override async messageRun(message: Message, args: Args) {
		if (!message.guildId || !this.isSendableChannel(message.channel)) return;
		const channel = message.channel;

		const mention = await args.pickResult('user');
		const targetUser = mention.isOk() ? mention.unwrap() : message.author;
		const days = 7;
		const summary = await this.container.analytics.getMemberSummary(message.guildId, targetUser.id, days);

		if (!summary) {
			await channel.send('No analytics data found for that user.');
			return;
		}

		const files = await this.buildMemberAttachments(summary, days).catch((error) => {
			this.container.logger.warn('Failed to render member stats card', error);
			return [] as AttachmentBuilder[];
		});
		await channel.send(files.length ? { files } : { content: 'Failed to render the analytics card.' });
	}

	private async buildMemberAttachments(summary: MemberStatSummary, days: number): Promise<AttachmentBuilder[]> {
		const buffer = await renderMemberStatsCard(summary, days);
		const filename = `member-${summary.userId}.png`;
		return [new AttachmentBuilder(buffer, { name: filename })];
	}

	private isSendableChannel(channel: Message['channel'] | null): channel is SendableChannel {
		return Boolean(channel && 'send' in channel);
	}

}