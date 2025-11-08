import type { MessageCommandSuccessPayload } from '@sapphire/framework';
import { Listener, LogLevel } from '@sapphire/framework';
import type { Logger } from '@sapphire/plugin-logger';
import { logSuccessCommand } from '../../../lib/utils';
import type { TrackCommandPayload } from '../../../lib/analytics';

export class UserEvent extends Listener {
	public override run(payload: MessageCommandSuccessPayload) {
		logSuccessCommand(payload);
		this.trackAnalytics(payload);
	}

	public override onLoad() {
		this.enabled = (this.container.logger as Logger).level <= LogLevel.Debug;
		return super.onLoad();
	}

	private trackAnalytics(payload: MessageCommandSuccessPayload) {
		const guildId = payload.message.guildId;
		if (!guildId) return;

		const { analytics } = this.container;
		const message = payload.message;
		const channel = message.channel;
		const guild = message.guild;
		const user = message.author;

		const channelName = channel && 'name' in channel ? (channel as { name: string | null }).name : null;

		const data: TrackCommandPayload = {
			guildId,
			guildName: guild?.name,
			guildIconUrl: guild?.iconURL() ?? undefined,
			channelId: message.channelId,
			channelName,
			channelType: channel?.type ?? null,
			userId: user.id,
			username: user.username,
			discriminator: user.discriminator,
			displayName: message.member?.displayName ?? user.username,
			avatarUrl: user.displayAvatarURL({ size: 256 }) ?? undefined,
			isBot: user.bot,
			timestamp: message.createdAt,
			commandName: payload.command.name
		};

		void analytics.trackCommand(data);
	}
}
