import { ApplyOptions } from '@sapphire/decorators';
import { Events, Listener } from '@sapphire/framework';
import type { GuildMember } from 'discord.js';
import type { TrackMemberLeavePayload } from '../lib/analytics';

@ApplyOptions<Listener.Options>({ event: Events.GuildMemberRemove })
export class GuildMemberRemoveListener extends Listener {
	public override run(member: GuildMember) {
		if (!member.guild) return;

		const timestamp = new Date();
		const user = member.user;

		const payload: TrackMemberLeavePayload = {
			guildId: member.guild.id,
			guildName: member.guild.name,
			guildIconUrl: member.guild.iconURL() ?? undefined,
			userId: member.id,
			username: user?.username,
			discriminator: user?.discriminator,
			displayName: member.displayName,
			avatarUrl: user?.displayAvatarURL({ size: 256 }) ?? undefined,
			isBot: Boolean(user?.bot),
			joinedAt: member.joinedAt ?? undefined,
			leftAt: timestamp,
			timestamp
		};

		void this.container.analytics.trackMemberLeave(payload);
	}
}
