import { ApplyOptions } from '@sapphire/decorators';
import { Args, Command } from '@sapphire/framework';
import {
	ApplicationIntegrationType,
	AttachmentBuilder,
	Guild,
	InteractionContextType,
	Message,
	PermissionFlagsBits
} from 'discord.js';
import { renderVoiceActivityCard, type VoiceActivitySummary } from '../../lib/analytics';

type SendableChannel = Extract<Message['channel'], { send: unknown }>;

@ApplyOptions<Command.Options>({
	name: 'analytics-voice',
	description: 'Show a voice activity overview for this server.',
	aliases: ['avoice', 'voicecard'],
	requiredUserPermissions: ['ManageGuild'],
	runIn: ['GUILD_TEXT']
})
export class AnalyticsVoiceCommand extends Command {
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
						.setDescription('How many days of voice analytics to include (1-30). Defaults to 7.')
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
		const summary = await this.container.analytics.getVoiceActivitySummary(interaction.guildId, days);

		if (!summary) {
			return interaction.reply({ content: 'No voice analytics data available for this server yet.', ephemeral: true });
		}

		const attachment = await this.buildAttachment(summary, interaction.guild ?? undefined);
		return attachment
			? interaction.reply({ files: [attachment], ephemeral: true })
			: interaction.reply({ content: 'Failed to render the analytics card.', ephemeral: true });
	}

	public override async messageRun(message: Message, args: Args) {
		if (!message.guildId || !this.isSendableChannel(message.channel)) return;
		const channel = message.channel;

		const daysResult = await args.pickResult('integer');
		const days = daysResult.isOk() ? this.clampDays(daysResult.unwrap()) : 7;

		const summary = await this.container.analytics.getVoiceActivitySummary(message.guildId, days);
		if (!summary) {
			await channel.send('No voice analytics data available for this server yet.');
			return;
		}

		const attachment = await this.buildAttachment(summary, message.guild ?? undefined);
		await channel.send(attachment ? { files: [attachment] } : { content: 'Failed to render the analytics card.' });
	}

	private async buildAttachment(summary: VoiceActivitySummary, guild?: Guild | null) {
		try {
			const hydrated = guild ? await this.hydrateVoiceSummary(guild, summary) : summary;
			const buffer = await renderVoiceActivityCard(hydrated);
			const filename = `voice-${summary.guildId}.png`;
			return new AttachmentBuilder(buffer, { name: filename });
		} catch (error) {
			this.container.logger.warn('Failed to render voice analytics card', error);
			return null;
		}
	}

	private async hydrateVoiceSummary(guild: Guild, summary: VoiceActivitySummary): Promise<VoiceActivitySummary> {
		if (!summary.topChannels.length) return summary;

		const resolved = await Promise.all(
			summary.topChannels.map(async (entry) => {
				if (entry.name) return entry;
				const cached = guild.channels.cache.get(entry.channelId);
				if (cached?.name) {
					return { ...entry, name: cached.name };
				}

				const fetched = await guild.channels.fetch(entry.channelId).catch(() => null);
				if (fetched?.name) {
					return { ...entry, name: fetched.name };
				}

				return entry;
			})
		);

		return { ...summary, topChannels: resolved };
	}

	private clampDays(value: number) {
		if (Number.isNaN(value)) return 7;
		return Math.min(Math.max(value, 1), 30);
	}

	private isSendableChannel(channel: Message['channel'] | null): channel is SendableChannel {
		return Boolean(channel && 'send' in channel);
	}
}
