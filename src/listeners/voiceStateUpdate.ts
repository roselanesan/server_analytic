import { ApplyOptions } from '@sapphire/decorators';
import { Events, Listener } from '@sapphire/framework';
import type { VoiceState } from 'discord.js';
import type { TrackVoiceSessionEndPayload, TrackVoiceSessionStartPayload } from '../lib/analytics';

@ApplyOptions<Listener.Options>({ event: Events.VoiceStateUpdate })
export class VoiceStateUpdateListener extends Listener {
	public override async run(oldState: VoiceState, newState: VoiceState) {
		const guild = newState.guild ?? oldState.guild;
		if (!guild) return;

		const analytics = this.container.analytics;
		const config = await analytics.getGuildConfig(guild.id);
		if (!config.enabled || !config.collectVoice) return;

		const user = newState.member?.user ?? oldState.member?.user ?? this.container.client.users.cache.get(newState.id ?? oldState.id);
		const isBot = user?.bot ?? false;
		if (isBot && !config.includeBots) return;

		const now = new Date();

		if (oldState.channelId && oldState.channelId !== newState.channelId) {
			const payload: TrackVoiceSessionEndPayload = {
				guildId: guild.id,
				userId: oldState.id,
				channelId: oldState.channelId,
				endedAt: now,
				isBot
			};

			void analytics.trackVoiceSessionEnd(payload);
		}

		if (newState.channelId && oldState.channelId !== newState.channelId) {
			const payload: TrackVoiceSessionStartPayload = {
				guildId: guild.id,
				userId: newState.id,
				channelId: newState.channelId,
				startedAt: now,
				isBot
			};

			void analytics.trackVoiceSessionStart(payload);
		}
	}
}
