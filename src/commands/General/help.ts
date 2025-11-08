import { ApplyOptions } from '@sapphire/decorators';
import { Command } from '@sapphire/framework';
import {
	ApplicationIntegrationType,
	EmbedBuilder,
	InteractionContextType,
	Message
} from 'discord.js';

@ApplyOptions<Command.Options>({
	description: 'Display a list of available commands.'
})
export class HelpCommand extends Command {
	public override registerApplicationCommands(registry: Command.Registry) {
		const integrationTypes: ApplicationIntegrationType[] = [
			ApplicationIntegrationType.GuildInstall,
			ApplicationIntegrationType.UserInstall
		];
		const contexts: InteractionContextType[] = [
			InteractionContextType.BotDM,
			InteractionContextType.Guild,
			InteractionContextType.PrivateChannel
		];

		registry.registerChatInputCommand({
			name: this.name,
			description: this.description,
			integrationTypes,
			contexts
		});
	}

	public override async messageRun(message: Message) {
		const embed = this.buildHelpEmbed();

		if (!message.channel?.isSendable()) return;

		return message.channel.send({ embeds: [embed] });
	}

	public override async chatInputRun(interaction: Command.ChatInputCommandInteraction) {
		const embed = this.buildHelpEmbed();

		return interaction.reply({ embeds: [embed], ephemeral: true });
	}

	private buildHelpEmbed(): EmbedBuilder {
		const commandStore = this.container.stores.get('commands');
		const grouped = new Map<string, Command[]>();

		for (const command of commandStore.values()) {
			if (!command.enabled) continue;
			if (this.isOwnerOnly(command)) continue;

			const category = command.category ?? 'General';
			const commandsInCategory = grouped.get(category) ?? [];
			commandsInCategory.push(command);
			grouped.set(category, commandsInCategory);
		}

		for (const [, commands] of grouped) {
			commands.sort((a, b) => a.name.localeCompare(b.name));
		}

		const embed = new EmbedBuilder()
			.setTitle('Help')
			.setColor(0x5865f2)
			.setDescription('Here are the commands you can use:');

		if (grouped.size === 0) {
			embed.setDescription('No commands are currently available.');
			return embed;
		}

		for (const [category, commands] of grouped) {
			const value = commands
				.map((command) => {
					const description = command.description?.trim() || 'No description provided.';
					return `• \`${command.name}\` — ${description}`;
				})
				.join('\n');

			embed.addFields({ name: category, value });
		}

		return embed;
	}


	private isOwnerOnly(command: Command): boolean {
		const isContainerArray = (entry: Command['preconditions']['entries'][number]): entry is Command['preconditions'] =>
			typeof entry === 'object' && entry !== null && Reflect.has(entry, 'entries');

		const hasOwnerOnly = (preconditions: Command['preconditions']): boolean => {
			for (const entry of preconditions.entries) {
				if (isContainerArray(entry) && hasOwnerOnly(entry)) return true;
				const maybeSingle = entry as { name?: unknown };
				if (typeof maybeSingle.name === 'string' && maybeSingle.name === 'OwnerOnly') return true;
			}

			return false;
		};

		return hasOwnerOnly(command.preconditions);
	}
}
