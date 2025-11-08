import { ApplyOptions } from '@sapphire/decorators';
import { Args, Command } from '@sapphire/framework';
import {
	ApplicationIntegrationType,
	AttachmentBuilder,
	InteractionContextType,
	Message,
	PermissionFlagsBits
} from 'discord.js';
import { renderMemberFlowCard, type MemberFlowSummary } from '../../lib/analytics';

type SendableChannel = Extract<Message['channel'], { send: unknown }>;

@ApplyOptions<Command.Options>({
	name: 'memberchart',
	description: 'Visualize how many members joined or left this server.',
	aliases: ['memberflow', 'members-chart'],
	requiredUserPermissions: ['ManageGuild'],
	runIn: ['GUILD_TEXT']
})
export class MemberChartCommand extends Command {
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
						.setDescription('How many days to include (1-30). Defaults to 14.')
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

		const days = interaction.options.getInteger('days') ?? 14;
		const summary = await this.container.analytics.getGuildMemberFlow(interaction.guildId, days);

		if (!summary) {
			return interaction.reply({ content: 'No member analytics data found for this server yet.', ephemeral: true });
		}

		const attachment = await this.buildMemberFlowAttachment(summary, days);
		return attachment
			? interaction.reply({ files: [attachment], ephemeral: true })
			: interaction.reply({ content: 'Failed to render the member chart.', ephemeral: true });
	}

	public override async messageRun(message: Message, args: Args) {
		if (!message.guildId || !this.isSendableChannel(message.channel)) return;
		const channel = message.channel;

		const daysResult = await args.pickResult('integer');
		const days = daysResult.isOk() ? this.clampDays(daysResult.unwrap()) : 14;

		const summary = await this.container.analytics.getGuildMemberFlow(message.guildId, days);
		if (!summary) {
			await channel.send('No member analytics data found for this server yet.');
			return;
		}

		const attachment = await this.buildMemberFlowAttachment(summary, days);
		await channel.send(attachment ? { files: [attachment] } : { content: 'Failed to render the member chart.' });
	}

	private async buildMemberFlowAttachment(summary: MemberFlowSummary, days: number) {
		try {
			const buffer = await renderMemberFlowCard(summary, days);
			const filename = `member-flow-${summary.guildId}.png`;
			return new AttachmentBuilder(buffer, { name: filename });
		} catch (error) {
			this.container.logger.warn('Failed to render member flow card', error);
			return null;
		}
	}

	private clampDays(value: number) {
		if (Number.isNaN(value)) return 14;
		return Math.min(Math.max(value, 1), 30);
	}

	private isSendableChannel(channel: Message['channel'] | null): channel is SendableChannel {
		return Boolean(channel && 'send' in channel);
	}
}
