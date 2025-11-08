import { ApplyOptions } from '@sapphire/decorators';
import { Events, Listener } from '@sapphire/framework';
import type { Message } from 'discord.js';
import type { TrackMessagePayload } from '../lib/analytics';

@ApplyOptions<Listener.Options>({ event: Events.MessageCreate })
export class MessageCreateListener extends Listener {
	public override run(message: Message) {
		if (!message.guild) return;
		if (message.author.bot) return;

		const payload: TrackMessagePayload = {
			guildId: message.guild.id,
			guildName: message.guild.name,
			guildIconUrl: message.guild.iconURL() ?? undefined,
			channelId: message.channel.id,
			channelName: this.resolveChannelName(message),
			channelType: message.channel.type,
			userId: message.author.id,
			username: message.author.username,
			discriminator: message.author.discriminator,
			displayName: message.member?.displayName ?? message.author.username,
			avatarUrl: message.author.displayAvatarURL({ size: 256 }) ?? undefined,
			isBot: message.author.bot,
			timestamp: message.createdAt,
			attachments: message.attachments.size,
			wordCount: this.countWords(message.content),
			mentionCount: this.countMentions(message)
		};

		void this.container.analytics.trackMessage(payload);
	}

	private countWords(content: string): number {
		const trimmed = content.trim();
		if (!trimmed) return 0;
		return trimmed.split(/\s+/u).length;
	}

	private countMentions(message: Message): number {
		let count = message.mentions.users.size + message.mentions.roles.size;
		if (message.mentions.everyone) count += 1;
		return count;
	}

	private resolveChannelName(message: Message): string | null {
		const channel = message.channel as { name?: unknown };
		return typeof channel.name === 'string' ? channel.name : null;
	}
}
