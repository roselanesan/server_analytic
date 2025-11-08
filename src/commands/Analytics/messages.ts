import { ApplyOptions } from '@sapphire/decorators';
import { Args, Command } from '@sapphire/framework';
import {
	ApplicationIntegrationType,
	AttachmentBuilder,
	InteractionContextType,
	Message,
	PermissionFlagsBits
} from 'discord.js';
import { renderMessageSummaryCard, type GuildMessageSnapshot } from '../../lib/analytics';

type SendableChannel = Extract<Message['channel'], { send: unknown }>;

@ApplyOptions<Command.Options>({
	name: 'analytics-messages',
	description: 'Show a message-focused analytics summary for this server.',
	aliases: ['amessages', 'messagescard'],
	requiredUserPermissions: ['ManageGuild'],
	runIn: ['GUILD_TEXT']
})
export class AnalyticsMessagesCommand extends Command {
	public override registerApplicationCommands(registry: Command.Registry) {
		const integrationTypes: ApplicationIntegrationType[] = [
			ApplicationIntegrationType.GuildInstall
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
				.setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
				.addIntegerOption((option) =>
					option
						.setName('days')
						.setDescription('How many days to include in the server lookback (1-30). Defaults to 7.')
						.setRequired(false)
						.setMinValue(1)
						.setMaxValue(30)
				)
		);
	}

	public override async chatInputRun(interaction: Command.ChatInputCommandInteraction) {
		if (!interaction.guildId) {
			return interaction.reply({ content: 'This command can only be used in a server.', ephemeral: true });
		}

		const days = interaction.options.getInteger('days') ?? 7;
		const snapshot = await this.container.analytics.getGuildMessageSnapshot(interaction.guildId, days);

		if (!snapshot) {
			return interaction.reply({ content: 'No analytics data available for this server yet.', ephemeral: true });
		}

		const attachment = await this.buildAttachment(snapshot);
		return attachment
			? interaction.reply({ files: [attachment], ephemeral: true })
			: interaction.reply({ content: 'Failed to render the analytics card.', ephemeral: true });
	}

	public override async messageRun(message: Message, args: Args) {
		if (!message.guildId || !this.isSendableChannel(message.channel)) return;
		const channel = message.channel;

		const daysResult = await args.pickResult('integer');
		const days = daysResult.isOk() ? this.clampDays(daysResult.unwrap()) : 7;

		const snapshot = await this.container.analytics.getGuildMessageSnapshot(message.guildId, days);
		if (!snapshot) {
			await channel.send('No analytics data available for this server yet.');
			return;
		}

		const attachment = await this.buildAttachment(snapshot);
		await channel.send(attachment ? { files: [attachment] } : { content: 'Failed to render the analytics card.' });
	}

	private async buildAttachment(snapshot: GuildMessageSnapshot) {
		try {
			const buffer = await renderMessageSummaryCard(snapshot);
			const filename = `messages-${snapshot.guildId}.png`;
			return new AttachmentBuilder(buffer, { name: filename });
		} catch (error) {
			this.container.logger.warn('Failed to render messages analytics card', error);
			return null;
		}
	}

	private clampDays(value: number) {
		if (Number.isNaN(value)) return 7;
		return Math.min(Math.max(value, 1), 30);
	}

	private isSendableChannel(channel: Message['channel'] | null): channel is SendableChannel {
		return Boolean(channel && 'send' in channel);
	}
}
