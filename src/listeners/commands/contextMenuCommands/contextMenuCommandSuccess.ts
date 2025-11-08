import { Listener, LogLevel, type ContextMenuCommandSuccessPayload } from '@sapphire/framework';
import type { Logger } from '@sapphire/plugin-logger';
import { logSuccessCommand } from '../../../lib/utils';
import type { TrackCommandPayload } from '../../../lib/analytics';
import type { GuildMember } from 'discord.js';

export class UserListener extends Listener {
	public override run(payload: ContextMenuCommandSuccessPayload) {
		logSuccessCommand(payload);
		this.trackAnalytics(payload);
	}

	public override onLoad() {
		this.enabled = (this.container.logger as Logger).level <= LogLevel.Debug;
		return super.onLoad();
	}

	private trackAnalytics(payload: ContextMenuCommandSuccessPayload) {
		const guildId = payload.interaction.guildId;
		if (!guildId) return;

		const { analytics } = this.container;
		const interaction = payload.interaction;
		const channel = interaction.channel;
		const guild = interaction.guild;
		const user = interaction.user;
		const member = interaction.member;
		const displayName = this.resolveDisplayName(member, user.username);
		const channelName = channel && 'name' in channel ? (channel as { name: string | null }).name : null;

		const data: TrackCommandPayload = {
			guildId,
			guildName: guild?.name,
			guildIconUrl: guild?.iconURL() ?? undefined,
			channelId: interaction.channelId,
			channelName,
			channelType: channel?.type ?? null,
			userId: user.id,
			username: user.username,
			discriminator: user.discriminator,
			displayName,
			avatarUrl: user.displayAvatarURL({ size: 256 }) ?? undefined,
			isBot: user.bot,
			timestamp: interaction.createdAt,
			commandName: payload.command.name
		};

		void analytics.trackCommand(data);
	}

	private resolveDisplayName(member: ContextMenuCommandSuccessPayload['interaction']['member'], fallback: string): string {
		if (!member) return fallback;
		if (typeof (member as GuildMember).displayName === 'string') {
			return (member as GuildMember).displayName;
		}
		const nick = (member as { nick?: string }).nick;
		return nick ?? fallback;
	}
}
