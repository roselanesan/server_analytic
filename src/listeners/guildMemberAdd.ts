import { ApplyOptions } from '@sapphire/decorators';
import { Events, Listener } from '@sapphire/framework';
import type { GuildMember } from 'discord.js';
import type { TrackMemberJoinPayload } from '../lib/analytics';

@ApplyOptions<Listener.Options>({ event: Events.GuildMemberAdd })
export class GuildMemberAddListener extends Listener {
	public override run(member: GuildMember) {
		if (!member.guild) return;

		const joinedAt = member.joinedAt ?? new Date();
		const payload: TrackMemberJoinPayload = {
			guildId: member.guild.id,
			guildName: member.guild.name,
			guildIconUrl: member.guild.iconURL() ?? undefined,
			userId: member.id,
			username: member.user.username,
			discriminator: member.user.discriminator,
			displayName: member.displayName,
			avatarUrl: member.user.displayAvatarURL({ size: 256 }) ?? undefined,
			isBot: member.user.bot,
			joinedAt,
			timestamp: joinedAt
		};

		void this.container.analytics.trackMemberJoin(payload);
	}
}
