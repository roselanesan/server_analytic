import { ApplyOptions } from '@sapphire/decorators';
import { Args, Command } from '@sapphire/framework';
import { codeBlock } from '@sapphire/utilities';
import { inspect } from 'node:util';
import {
	ApplicationIntegrationType,
	EmbedBuilder,
	InteractionContextType,
	Message
} from 'discord.js';

@ApplyOptions<Command.Options>({
	name: 'eval',
	description: 'Evaluate arbitrary JavaScript.',
	preconditions: ['OwnerOnly'],
	detailedDescription: 'Runs JavaScript with access to the bot context. Restricted to bot owners.'
})
export class EvalCommand extends Command {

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

		registry.registerChatInputCommand((builder) =>
			builder
				.setName(this.name)
				.setDescription(this.description)
				.setIntegrationTypes(integrationTypes)
				.setContexts(contexts)
				.addStringOption((option) =>
					option
						.setName('code')
						.setDescription('The JavaScript code to evaluate.')
						.setRequired(true)
				)
		);
	}

	public override async messageRun(message: Message, args: Args) {
		const code = await args.rest('string');
		return this.safeEval(message, code);
	}

	public override async chatInputRun(interaction: Command.ChatInputCommandInteraction) {
		const code = interaction.options.getString('code', true);
		return this.safeEval(interaction, code);
	}

	private async safeEval(
		context: Message | Command.ChatInputCommandInteraction,
		code: string
	) {
		let success = false;
		let result: unknown;
		let error: unknown;

		try {
			// eslint-disable-next-line no-eval
			const evaluated = await eval(code);
			result = evaluated;
			success = true;
		} catch (err) {
			error = err;
		}

		const embed = new EmbedBuilder()
			.setTitle('Eval Result')
			.setColor(success ? 0x57f287 : 0xed4245)
			.addFields(
				{
					name: 'Input',
					value: codeBlock('ts', code.slice(0, 1000) || 'No input provided')
				},
				{
					name: 'Output',
					value: this.formatOutput(success ? result : error)
				}
			)
			.setTimestamp();

		if (context instanceof Message) {
			if (!context.channel?.isSendable()) return;
			return context.channel.send({ embeds: [embed] });
		}

		if (context.deferred || context.replied) {
			return context.editReply({ embeds: [embed] });
		}

		return context.reply({ embeds: [embed], ephemeral: true });
	}

	private formatOutput(value: unknown): string {
		if (typeof value === 'string') {
			return value.length ? codeBlock('ts', value.slice(0, 1000)) : 'No output produced';
		}

		return codeBlock('ts', inspect(value, { depth: 1 }).slice(0, 1000));
	}
}
