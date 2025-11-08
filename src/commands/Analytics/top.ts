import { ApplyOptions } from '@sapphire/decorators';
import { Args, Command } from '@sapphire/framework';
import {
	ApplicationIntegrationType,
	AttachmentBuilder,
	InteractionContextType,
	Message
} from 'discord.js';
import type { GuildOverviewSummary, TopScope } from '../../lib/analytics';
import { renderTopStatsCard } from '../../lib/analytics';

type SendableChannel = Extract<Message['channel'], { send: unknown }>;

@ApplyOptions<Command.Options>({
	name: 'analytics-top',
	description: 'Show top members and channels for this server.',
	aliases: ['atop', 'topstats']
})
export class AnalyticsTopCommand extends Command {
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
				.addStringOption((option) =>
					option
						.setName('type')
						.setDescription('Whether to show members, channels, or both.')
						.addChoices(
							{ name: 'Members', value: 'members' },
							{ name: 'Channels', value: 'channels' },
							{ name: 'Both', value: 'both' }
						)
						.setRequired(false)
				)
				.addIntegerOption((option) =>
					option
						.setName('limit')
						.setDescription('How many entries to show (1-10). Defaults to 5.')
						.setRequired(false)
						.setMinValue(1)
						.setMaxValue(10)
				)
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

		const scope = (interaction.options.getString('type') as TopScope | null) ?? 'both';
		const days = interaction.options.getInteger('days') ?? 7;
		const limit = this.clamp(interaction.options.getInteger('limit') ?? 5, 1, 10);

		const overview = await this.container.analytics.getGuildOverview(interaction.guildId, days);
		if (!overview) {
			return interaction.reply({ content: 'No analytics data found for this server yet.', ephemeral: true });
		}

		const attachment = await this.buildTopAttachment(overview, scope, limit, days);
		if (!attachment) {
			return interaction.reply({ content: 'Failed to render the analytics card.', ephemeral: true });
		}

		return interaction.reply({ files: [attachment], ephemeral: true });
	}

	public override async messageRun(message: Message, args: Args) {
		if (!message.guildId || !this.isSendableChannel(message.channel)) return;
		const channel = message.channel;

		const typeResult = await args.pickResult('string');
		const scope = this.resolveScope(typeResult.isOk() ? typeResult.unwrap() : undefined);

		const limitResult = await args.pickResult('integer');
		const limit = limitResult.isOk() ? this.clamp(limitResult.unwrap(), 1, 10) : 5;

		const daysResult = await args.pickResult('integer');
		const days = daysResult.isOk() ? this.clamp(daysResult.unwrap(), 1, 30) : 7;

		const overview = await this.container.analytics.getGuildOverview(message.guildId, days);
		if (!overview) {
			await channel.send('No analytics data found for this server yet.');
			return;
		}

		const attachment = await this.buildTopAttachment(overview, scope, limit, days);
		await channel.send(attachment ? { files: [attachment] } : { content: 'Failed to render the analytics card.' });
	}

	private async buildTopAttachment(overview: GuildOverviewSummary, scope: TopScope, limit: number, days: number) {
		try {
			const buffer = await renderTopStatsCard(overview, scope, limit, days);
			const filename = `top-${scope}-${overview.guildId}.png`;
			return new AttachmentBuilder(buffer, { name: filename });
		} catch (error) {
			this.container.logger.warn('Failed to render top stats card', error);
			return null;
		}
	}

	private resolveScope(value?: string): TopScope {
		if (!value) return 'both';
		switch (value.toLowerCase()) {
			case 'members':
			case 'member':
			case 'users':
				return 'members';
			case 'channels':
			case 'channel':
			case 'ch':
				return 'channels';
			default:
				return 'both';
		}
	}

	private clamp(value: number, min: number, max: number) {
		if (Number.isNaN(value)) return min;
		return Math.min(Math.max(value, min), max);
	}

	private isSendableChannel(channel: Message['channel'] | null): channel is SendableChannel {
		return Boolean(channel && 'send' in channel);
	}
}
