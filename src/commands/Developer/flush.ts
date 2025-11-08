import { ApplyOptions } from '@sapphire/decorators';
import { Command } from '@sapphire/framework';
import {
	ApplicationIntegrationType,
	EmbedBuilder,
	InteractionContextType,
	Message
} from 'discord.js';
import type { AnalyticsFlushResult } from '../../lib/analytics';

type SendableChannel = Extract<Message['channel'], { send: unknown }>;

@ApplyOptions<Command.Options>({
	name: 'analytics-flush',
	description: 'Flush cached analytics data to the database.',
	aliases: ['aflush', 'afl'],
	preconditions: ['OwnerOnly']
})
export class AnalyticsFlushDeveloperCommand extends Command {
	public override registerApplicationCommands(registry: Command.Registry) {
		const integrationTypes: ApplicationIntegrationType[] = [
			ApplicationIntegrationType.GuildInstall,
			ApplicationIntegrationType.UserInstall
		];
		const contexts: InteractionContextType[] = [
			InteractionContextType.Guild,
			InteractionContextType.BotDM,
			InteractionContextType.PrivateChannel
		];

		registry.registerChatInputCommand((builder) =>
			builder
				.setName(this.name)
				.setDescription(this.description)
				.setContexts(contexts)
				.setIntegrationTypes(integrationTypes)
		);
	}

	public override async chatInputRun(interaction: Command.ChatInputCommandInteraction) {
		await interaction.deferReply({ ephemeral: true });
		const result = await this.container.analytics.flushPending();
		const embed = this.buildResultEmbed(result);
		return interaction.editReply({ embeds: [embed] });
	}

	public override async messageRun(message: Message) {
		const channel = message.channel;
		if (!this.isSendableChannel(channel)) return;

		const result = await this.container.analytics.flushPending();
		const embed = this.buildResultEmbed(result);
		await channel.send({ embeds: [embed] });
	}

	private buildResultEmbed(result: AnalyticsFlushResult) {
		const embed = new EmbedBuilder()
			.setTitle('Analytics Flush')
			.setColor(result.skipped ? 0xffa600 : 0x57f287)
			.addFields(
				{ name: 'Processed Sets', value: result.processedPairs.toString(), inline: true },
				{ name: 'Guilds Updated', value: result.guilds.toString(), inline: true },
				{ name: 'Messages', value: result.messages.toString(), inline: true },
				{ name: 'Commands', value: result.commands.toString(), inline: true },
				{ name: 'Members', value: result.members.toString(), inline: true },
				{ name: 'Channels', value: result.channels.toString(), inline: true }
			);

		if (result.skipped) {
			embed.setFooter({ text: 'Flush already in progress.' });
		}

		return embed;
	}

	private isSendableChannel(channel: Message['channel'] | null): channel is SendableChannel {
		return Boolean(channel && 'send' in channel);
	}
}
