import { ApplyOptions } from '@sapphire/decorators';
import { Args, Command } from '@sapphire/framework';
import {
	ApplicationIntegrationType,
	AttachmentBuilder,
	InteractionContextType,
	Message,
	PermissionFlagsBits
} from 'discord.js';
import type { GuildOverviewSummary } from '../../lib/analytics';
import { renderGuildStatsCard } from '../../lib/analytics';

type SendableChannel = Extract<Message['channel'], { send: unknown }>;

@ApplyOptions<Command.Options>({
	name: 'analytics-guild',
	description: 'View an overview of this server\'s analytics.',
	aliases: ['aguild', 'aoverview'],
	requiredUserPermissions: ['ManageGuild'],
	runIn: ['GUILD_TEXT']
})
export class AnalyticsGuildCommand extends Command {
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
						.setDescription('How many days to include (1-30). Defaults to 7.')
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
		const overview = await this.container.analytics.getGuildOverview(interaction.guildId, days);

		if (!overview) {
			return interaction.reply({ content: 'No analytics data found for this server yet.', ephemeral: true });
		}

		const files = await this.buildGuildAttachments(overview, days).catch((error) => {
			this.container.logger.warn('Failed to render guild stats card', error);
			return [] as AttachmentBuilder[];
		});
		return files.length
			? interaction.reply({ files, ephemeral: true })
			: interaction.reply({ content: 'Failed to render the analytics card.', ephemeral: true });
	}

	public override async messageRun(message: Message, args: Args) {
		if (!message.guildId || !this.isSendableChannel(message.channel)) return;
		const channel = message.channel;

		const daysResult = await args.pickResult('integer');
		const days = daysResult.isOk() ? this.clampDays(daysResult.unwrap()) : 7;

		const overview = await this.container.analytics.getGuildOverview(message.guildId, days);
		if (!overview) {
			await channel.send('No analytics data found for this server yet.');
			return;
		}

		const files = await this.buildGuildAttachments(overview, days).catch((error) => {
			this.container.logger.warn('Failed to render guild stats card', error);
			return [] as AttachmentBuilder[];
		});
		await channel.send(files.length ? { files } : { content: 'Failed to render the analytics card.' });
	}

	private async buildGuildAttachments(overview: GuildOverviewSummary, days: number): Promise<AttachmentBuilder[]> {
		const buffer = await renderGuildStatsCard(overview, days);
		const filename = `guild-${overview.guildId}.png`;
		return [new AttachmentBuilder(buffer, { name: filename })];
	}

	private clampDays(value: number) {
		if (Number.isNaN(value)) return 7;
		return Math.min(Math.max(value, 1), 30);
	}

	private isSendableChannel(channel: Message['channel'] | null): channel is SendableChannel {
		return Boolean(channel && 'send' in channel);
	}

}
