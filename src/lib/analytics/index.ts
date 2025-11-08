import { container } from '@sapphire/framework';
import { AnalyticsManager } from './manager';
import { getPrisma, getRedis } from '../data';

export function registerAnalytics(): void {
	if (Reflect.has(container, 'analytics')) return;

	const manager = new AnalyticsManager(getPrisma(), getRedis());
	container.analytics = manager;
	manager.start();
}

export { AnalyticsManager };
export {
	renderCommandUsageCard,
	renderGuildStatsCard,
	renderMemberFlowCard,
	renderMemberStatsCard,
	renderMessageSummaryCard,
	renderTopStatsCard,
	renderVoiceActivityCard
} from './image';
export type {
	AnalyticsFlushResult,
	TrackCommandPayload,
	TrackMessagePayload,
	TrackMemberJoinPayload,
	TrackMemberLeavePayload,
	TrackVoiceSessionStartPayload,
	TrackVoiceSessionEndPayload,
	MemberStatSummary,
	GuildOverviewSummary,
	MemberFlowSummary,
	GuildMessageSnapshot,
	VoiceActivitySummary,
	CommandUsageSummary,
	AnalyticsConfig
} from './manager';
export type { TopScope } from './image';
