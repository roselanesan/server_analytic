import { ApplyOptions } from '@sapphire/decorators';
import { Args, Command } from '@sapphire/framework';
import {
	ApplicationIntegrationType,
	AttachmentBuilder,
	InteractionContextType,
	Message
} from 'discord.js';
import { renderCommandUsageCard, type CommandUsageSummary } from '../../lib/analytics';

type SendableChannel = Extract<Message['channel'], { send: unknown }>;

@ApplyOptions<Command.Options>({
	name: 'analytics-command-usage',
	description: 'Show command usage analytics for this server.',
	aliases: ['acmdusage', 'acusage'],
	preconditions: ['OwnerOnly'],
	runIn: ['GUILD_TEXT']
})
export class AnalyticsCommandUsageDeveloperCommand extends Command {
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

		await interaction.deferReply({ ephemeral: true });
		const days = this.clampDays(interaction.options.getInteger('days') ?? 7);
		const summary = await this.container.analytics.getCommandUsageSummary(interaction.guildId, days);

		if (!summary) {
			return interaction.editReply({ content: 'No analytics data available for this server yet.' });
		}

		const attachment = await this.buildAttachment(summary);
		return attachment
			? interaction.editReply({ files: [attachment] })
			: interaction.editReply({ content: 'Failed to render the analytics card.' });
	}

	public override async messageRun(message: Message, args: Args) {
		if (!message.guildId || !this.isSendableChannel(message.channel)) return;

		const daysResult = await args.pickResult('integer');
		const days = daysResult.isOk() ? this.clampDays(daysResult.unwrap()) : 7;

		const summary = await this.container.analytics.getCommandUsageSummary(message.guildId, days);
		if (!summary) {
			await message.channel.send('No analytics data available for this server yet.');
			return;
		}

		const attachment = await this.buildAttachment(summary);
		await message.channel.send(attachment ? { files: [attachment] } : { content: 'Failed to render the analytics card.' });
	}

	private async buildAttachment(summary: CommandUsageSummary) {
		try {
			const buffer = await renderCommandUsageCard(summary);
			const filename = `commands-${summary.guildId}.png`;
			return new AttachmentBuilder(buffer, { name: filename });
		} catch (error) {
			this.container.logger.warn('Failed to render command usage analytics card', error);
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
