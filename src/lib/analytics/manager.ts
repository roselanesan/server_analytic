import { container } from '@sapphire/framework';
import { MemberEventType } from '@prisma/client';
import type { ChannelType as PrismaChannelType, PrismaClient } from '@prisma/client';
import type Redis from 'ioredis';
import { ChannelType as DiscordChannelType } from 'discord.js';

export interface AnalyticsFlushResult {
	processedPairs: number;
	guilds: number;
	messages: number;
	commands: number;
	members: number;
	channels: number;
	skipped: boolean;
}

export interface MemberStatSummary {
	userId: string;
	username?: string;
	displayName?: string | null;
	avatarUrl?: string | null;
	isBot: boolean;
	totalMessages: number;
	totalCommands: number;
	totalMentionCount: number;
	totalVoiceMinutes: number;
	firstSeenAt: Date | null;
	lastSeenAt: Date | null;
	dailyBreakdown: Array<{
		date: Date;
		messageCount: number;
		commandCount: number;
		mentionCount: number;
		voiceMinutes: number;
	}>;
}

export interface GuildOverviewSummary {
	guildId: string;
	guildName?: string | null;
	guildIconUrl?: string | null;
	enabled: boolean;
	lastFlush: Date | null;
	messageCount: number;
	commandCount: number;
	activeMembers: number;
	voiceMinutes: number;
	newMembers: number;
	departedMembers: number;
	recentDays: Array<{
		date: Date;
		messageCount: number;
		commandCount: number;
		activeMembers: number;
		voiceMinutes: number;
		newMembers: number;
		departedMembers: number;
	}>;
	topMembers: Array<{
		userId: string;
		username?: string;
		displayName?: string | null;
		messages: number;
		commands: number;
		voiceMinutes: number;
	}>;
	topChannels: Array<{
		channelId: string;
		name?: string | null;
		messages: number;
		commands: number;
	}>;
}

export interface MemberFlowSummary {
	guildId: string;
	guildName?: string | null;
	guildIconUrl?: string | null;
	totalMembers: number;
	totalJoins: number;
	totalLeaves: number;
	recentDays: Array<{
		date: Date;
		newMembers: number;
		departedMembers: number;
	}>;
	timezone: string;
}

export interface GuildMessageSnapshot {
	guildId: string;
	guildName?: string | null;
	guildIconUrl?: string | null;
	lookbackDays: number;
	totalMessages: number;
	messageTotals: Record<'1d' | '7d' | '30d', number>;
	voiceTotals: Record<'1d' | '7d' | '30d', number>;
	topMembers: Array<{
		userId: string;
		username?: string;
		displayName?: string | null;
		messages: number;
	}>;
	topChannels: Array<{
		channelId: string;
		name?: string | null;
		messages: number;
	}>;
	timezone: string;
}

export interface VoiceActivitySummary {
	guildId: string;
	guildName?: string | null;
	guildIconUrl?: string | null;
	lookbackDays: number;
	totalVoiceMinutes: number;
	recentDays: Array<{
		date: Date;
		voiceMinutes: number;
	}>;
	topMembers: Array<{
		userId: string;
		username?: string;
		displayName?: string | null;
		voiceMinutes: number;
	}>;
	topChannels: Array<{
		channelId: string;
		name?: string | null;
		voiceMinutes: number;
	}>;
	timezone: string;
}

export interface CommandUsageSummary {
	guildId: string;
	guildName?: string | null;
	guildIconUrl?: string | null;
	lookbackDays: number;
	totalCommands: number;
	recentDays: Array<{
		date: Date;
		commandCount: number;
	}>;
	topCommands: Array<{
		commandName: string;
		uses: number;
		lastUsedAt: Date | null;
	}>;
	topUsers: Array<{
		userId: string;
		username?: string;
		displayName?: string | null;
		commandCount: number;
	}>;
	timezone: string;
}

export interface AnalyticsConfig {
	enabled: boolean;
	collectMessages: boolean;
	collectCommands: boolean;
	collectVoice: boolean;
	collectJoins: boolean;
	collectLeaves: boolean;
	countAttachments: boolean;
	countMentions: boolean;
	includeBots: boolean;
	includeThreads: boolean;
	lastFlush: Date | null;
}

const DEFAULT_ANALYTICS_CONFIG: Readonly<AnalyticsConfig> = {
	enabled: true,
	collectMessages: true,
	collectCommands: true,
	collectVoice: true,
	collectJoins: true,
	collectLeaves: true,
	countAttachments: true,
	countMentions: true,
	includeBots: false,
	includeThreads: true,
	lastFlush: null
};

interface ConfigCacheEntry {
	value: AnalyticsConfig;
	expiresAt: number;
}

export interface TrackMessagePayload {
	guildId: string;
	guildName?: string | null;
	guildIconUrl?: string | null;
	channelId: string;
	channelName?: string | null;
	channelType: DiscordChannelType;
	userId: string;
	username?: string;
	discriminator?: string;
	displayName?: string | null;
	avatarUrl?: string | null;
	isBot: boolean;
	timestamp: Date;
	attachments: number;
	wordCount: number;
	mentionCount: number;
}

export interface TrackCommandPayload {
	guildId: string;
	guildName?: string | null;
	guildIconUrl?: string | null;
	channelId?: string | null;
	channelName?: string | null;
	channelType?: DiscordChannelType | null;
	userId: string;
	username?: string;
	discriminator?: string;
	displayName?: string | null;
	avatarUrl?: string | null;
	isBot: boolean;
	timestamp: Date;
	commandName: string;
}

export interface TrackMemberJoinPayload {
	guildId: string;
	guildName?: string | null;
	guildIconUrl?: string | null;
	userId: string;
	username?: string;
	discriminator?: string;
	displayName?: string | null;
	avatarUrl?: string | null;
	isBot: boolean;
	joinedAt?: Date | null;
	timestamp: Date;
}

export interface TrackMemberLeavePayload {
	guildId: string;
	guildName?: string | null;
	guildIconUrl?: string | null;
	userId: string;
	username?: string;
	discriminator?: string;
	displayName?: string | null;
	avatarUrl?: string | null;
	isBot: boolean;
	joinedAt?: Date | null;
	leftAt?: Date | null;
	timestamp: Date;
}

export interface TrackVoiceSessionStartPayload {
	guildId: string;
	userId: string;
	channelId: string;
	startedAt: Date;
	isBot?: boolean;
}

export interface TrackVoiceSessionEndPayload {
	guildId: string;
	userId: string;
	channelId?: string | null;
	endedAt: Date;
	isBot?: boolean;
}

interface RedisMemberStats {
	messageCount?: number;
	commandCount?: number;
	mentionCount?: number;
	voiceSeconds?: number;
}

interface RedisChannelStats {
	messageCount?: number;
	commandCount?: number;
}

interface MemberMeta {
	username?: string;
	discriminator?: string;
	displayName?: string | null;
	avatarUrl?: string | null;
	isBot?: boolean;
	lastSeenAt?: string;
	joinedAt?: string;
}

interface ChannelMeta {
	name?: string | null;
	type: PrismaChannelType;
	isThread?: boolean;
	lastActivityAt?: string;
}

interface PersistContext {
	guildId: string;
	dateKey: string;
	guildName?: string | null;
	guildIconUrl?: string | null;
	guildMessageCount: number;
	guildCommandCount: number;
	guildVoiceSeconds: number;
	newMembers: number;
	departedMembers: number;
	attachmentCount: number;
	mentionCount: number;
	activeMembersCount: number;
	memberStats: Map<string, RedisMemberStats>;
	memberMeta: Map<string, MemberMeta>;
	channelStats: Map<string, RedisChannelStats>;
	channelMeta: Map<string, ChannelMeta>;
	commandStats: Map<string, number>;
}

export class AnalyticsManager {
	private readonly pendingPairsKey = 'analytics:pending-pairs';
	private readonly configCache = new Map<string, ConfigCacheEntry>();
	private readonly configTtlMs = 5 * 60 * 1000;
	private readonly flushIntervalMs: number;
	private readonly memberMetaCache = new Map<string, MemberMeta>();
	private flushTimer: NodeJS.Timeout | null = null;
	private isFlushing = false;

	public constructor(private readonly prisma: PrismaClient, private readonly redis: Redis, private readonly logger = container.logger) {
		this.flushIntervalMs = Number(process.env.ANALYTICS_FLUSH_INTERVAL_MS ?? 60000);
	}

	public start(): void {
		if (this.flushTimer) return;
		this.flushTimer = setInterval(() => {
			void this.flushPending().catch((error) => this.logger.error('Analytics flush failed', error));
		}, this.flushIntervalMs);
		this.flushTimer.unref();
	}

	public stop(): void {
		if (!this.flushTimer) return;
		clearInterval(this.flushTimer);
		this.flushTimer = null;
	}

	public async trackMessage(payload: TrackMessagePayload): Promise<void> {
		const config = await this.getGuildConfig(payload.guildId);
		if (!config.enabled || !config.collectMessages) return;
		if (payload.isBot && !config.includeBots) return;
		if (!config.includeThreads && this.isThreadChannel(payload.channelType)) return;

		const dateKey = this.getDateKey(payload.timestamp);
		const pipeline = this.redis.pipeline();
		const guildDailyKey = this.keyGuildDaily(payload.guildId, dateKey);
		const memberDailyKey = this.keyGuildMemberDaily(payload.guildId, dateKey);
		const channelDailyKey = this.keyGuildChannelDaily(payload.guildId, dateKey);
		const commandsDailyKey = this.keyGuildCommandDaily(payload.guildId, dateKey);
		const activeMembersKey = this.keyGuildActiveMembers(payload.guildId, dateKey);
		const guildMetaKey = this.keyGuildMeta(payload.guildId);
		const memberMetaKey = this.keyGuildMemberMeta(payload.guildId);
		const channelMetaKey = this.keyGuildChannelMeta(payload.guildId);

		pipeline.sadd(this.pendingPairsKey, this.serializePair(payload.guildId, dateKey));
		pipeline.hincrby(guildDailyKey, 'messageCount', 1);
		if (config.countAttachments && payload.attachments > 0) {
			pipeline.hincrby(guildDailyKey, 'attachmentCount', payload.attachments);
		}
		if (payload.wordCount > 0) {
			pipeline.hincrby(guildDailyKey, 'wordCount', payload.wordCount);
		}
		if (config.countMentions && payload.mentionCount > 0) {
			pipeline.hincrby(guildDailyKey, 'mentionCount', payload.mentionCount);
		}

		const guildMetaArgs: string[] = [];
		if (payload.guildName) {
			guildMetaArgs.push('name', payload.guildName);
		}
		if (payload.guildIconUrl) {
			guildMetaArgs.push('iconUrl', payload.guildIconUrl);
		}
		if (guildMetaArgs.length > 0) {
			pipeline.hset(guildMetaKey, ...guildMetaArgs);
		}

		const memberStatsField = `${payload.userId}|messageCount`;
		pipeline.hincrby(memberDailyKey, memberStatsField, 1);
		if (config.countMentions && payload.mentionCount > 0) {
			pipeline.hincrby(memberDailyKey, `${payload.userId}|mentionCount`, payload.mentionCount);
		}
		pipeline.sadd(activeMembersKey, payload.userId);

		const memberMeta = this.mergeMemberMeta(payload.guildId, payload.userId, {
			username: payload.username,
			discriminator: payload.discriminator,
			displayName: payload.displayName,
			avatarUrl: payload.avatarUrl ?? undefined,
			isBot: payload.isBot,
			lastSeenAt: payload.timestamp.toISOString()
		});
		pipeline.hset(memberMetaKey, payload.userId, JSON.stringify(memberMeta));

		const channelType = this.mapChannelType(payload.channelType);
		const channelStatsField = `${payload.channelId}|messageCount`;
		pipeline.hincrby(channelDailyKey, channelStatsField, 1);

		const channelMeta: ChannelMeta = {
			name: payload.channelName ?? null,
			type: channelType,
			isThread: channelType === 'THREAD',
			lastActivityAt: payload.timestamp.toISOString()
		};
		pipeline.hset(channelMetaKey, payload.channelId, JSON.stringify(channelMeta));

		// Ensure command hash exists for consistent flushing
		pipeline.hsetnx(commandsDailyKey, '__placeholder__', '0');

		try {
			await pipeline.exec();
		} catch (error) {
			this.logger.error('Failed to record analytics message payload', error);
		}
	}

	public async trackCommand(payload: TrackCommandPayload): Promise<void> {
		if (!payload.guildId) return;
		const config = await this.getGuildConfig(payload.guildId);
		if (!config.enabled || !config.collectCommands) return;
		if (payload.isBot && !config.includeBots) return;
		if (!config.includeThreads && this.isThreadChannel(payload.channelType)) return;

		const dateKey = this.getDateKey(payload.timestamp);
		const pipeline = this.redis.pipeline();
		const guildDailyKey = this.keyGuildDaily(payload.guildId, dateKey);
		const memberDailyKey = this.keyGuildMemberDaily(payload.guildId, dateKey);
		const channelDailyKey = this.keyGuildChannelDaily(payload.guildId, dateKey);
		const commandsDailyKey = this.keyGuildCommandDaily(payload.guildId, dateKey);
		const guildMetaKey = this.keyGuildMeta(payload.guildId);
		const memberMetaKey = this.keyGuildMemberMeta(payload.guildId);
		const channelMetaKey = this.keyGuildChannelMeta(payload.guildId);

		pipeline.sadd(this.pendingPairsKey, this.serializePair(payload.guildId, dateKey));
		pipeline.hincrby(guildDailyKey, 'commandCount', 1);
		pipeline.hincrby(commandsDailyKey, payload.commandName, 1);

		const guildMetaArgs: string[] = [];
		if (payload.guildName) {
			guildMetaArgs.push('name', payload.guildName);
		}
		if (payload.guildIconUrl) {
			guildMetaArgs.push('iconUrl', payload.guildIconUrl);
		}
		if (guildMetaArgs.length > 0) {
			pipeline.hset(guildMetaKey, ...guildMetaArgs);
		}

		const memberMeta = this.mergeMemberMeta(payload.guildId, payload.userId, {
			username: payload.username,
			discriminator: payload.discriminator,
			displayName: payload.displayName,
			avatarUrl: payload.avatarUrl ?? undefined,
			isBot: payload.isBot,
			lastSeenAt: payload.timestamp.toISOString()
		});
		pipeline.hset(memberMetaKey, payload.userId, JSON.stringify(memberMeta));
		pipeline.hincrby(memberDailyKey, `${payload.userId}|commandCount`, 1);

		if (payload.channelId) {
			const channelType = this.mapChannelType(payload.channelType ?? DiscordChannelType.GuildText);
			pipeline.hincrby(channelDailyKey, `${payload.channelId}|commandCount`, 1);
			const channelMeta: ChannelMeta = {
				name: payload.channelName ?? null,
				type: channelType,
				isThread: channelType === 'THREAD',
				lastActivityAt: payload.timestamp.toISOString()
			};
			pipeline.hset(channelMetaKey, payload.channelId, JSON.stringify(channelMeta));
		}

		try {
			await pipeline.exec();
		} catch (error) {
			this.logger.error('Failed to record analytics command payload', error);
		}
	}

	public async trackMemberJoin(payload: TrackMemberJoinPayload): Promise<void> {
		const config = await this.getGuildConfig(payload.guildId);
		if (!config.enabled || !config.collectJoins) return;
		if (payload.isBot && !config.includeBots) return;

		const dateKey = this.getDateKey(payload.timestamp);
		const pipeline = this.redis.pipeline();
		const guildDailyKey = this.keyGuildDaily(payload.guildId, dateKey);
		const guildMetaKey = this.keyGuildMeta(payload.guildId);
		const memberMetaKey = this.keyGuildMemberMeta(payload.guildId);

		pipeline.sadd(this.pendingPairsKey, this.serializePair(payload.guildId, dateKey));
		pipeline.hincrby(guildDailyKey, 'newMembers', 1);

		const guildMetaArgs: string[] = [];
		if (payload.guildName) guildMetaArgs.push('name', payload.guildName);
		if (payload.guildIconUrl) guildMetaArgs.push('iconUrl', payload.guildIconUrl);
		if (guildMetaArgs.length > 0) {
			pipeline.hset(guildMetaKey, ...guildMetaArgs);
		}

		const joinedAtIso = (payload.joinedAt ?? payload.timestamp).toISOString();
		const memberMeta = this.mergeMemberMeta(payload.guildId, payload.userId, {
			username: payload.username,
			discriminator: payload.discriminator,
			displayName: payload.displayName,
			avatarUrl: payload.avatarUrl ?? undefined,
			isBot: payload.isBot,
			joinedAt: joinedAtIso,
			lastSeenAt: payload.timestamp.toISOString()
		});
		pipeline.hset(memberMetaKey, payload.userId, JSON.stringify(memberMeta));

		try {
			await pipeline.exec();
		} catch (error) {
			this.logger.error('Failed to enqueue member join analytics payload', error);
		}

		try {
			await this.prisma.guildMember.upsert({
				where: {
					guildId_userId: {
						guildId: payload.guildId,
						userId: payload.userId
					}
				},
				update: {
					username: payload.username ?? undefined,
					discriminator: payload.discriminator ?? undefined,
					displayName: payload.displayName ?? undefined,
					avatarUrl: payload.avatarUrl ?? undefined,
					isBot: payload.isBot,
					joinedAt: payload.joinedAt ?? payload.timestamp,
					leftAt: null,
					lastSeenAt: payload.timestamp
				},
				create: {
					guildId: payload.guildId,
					userId: payload.userId,
					username: payload.username ?? undefined,
					discriminator: payload.discriminator ?? undefined,
					displayName: payload.displayName ?? undefined,
					avatarUrl: payload.avatarUrl ?? undefined,
					isBot: payload.isBot,
					joinedAt: payload.joinedAt ?? payload.timestamp,
					leftAt: null,
					totalMessages: 0,
					totalVoiceMinutes: 0,
					lastSeenAt: payload.timestamp
				}
			});
		} catch (error) {
			this.logger.error('Failed to upsert guild member during join tracking', error);
		}

		try {
			await this.prisma.memberEvent.create({
				data: {
					guildId: payload.guildId,
					userId: payload.userId,
					type: MemberEventType.JOIN,
					occurredAt: payload.timestamp,
					metadata: payload.displayName || payload.username ? { displayName: payload.displayName, username: payload.username } : undefined
				}
			});
		} catch (error) {
			this.logger.error('Failed to create member join event', error);
		}
	}

	public async trackMemberLeave(payload: TrackMemberLeavePayload): Promise<void> {
		const config = await this.getGuildConfig(payload.guildId);
		if (!config.enabled || !config.collectLeaves) return;
		if (payload.isBot && !config.includeBots) return;

		const dateKey = this.getDateKey(payload.timestamp);
		const pipeline = this.redis.pipeline();
		const guildDailyKey = this.keyGuildDaily(payload.guildId, dateKey);
		const guildMetaKey = this.keyGuildMeta(payload.guildId);
		const memberMetaKey = this.keyGuildMemberMeta(payload.guildId);

		pipeline.sadd(this.pendingPairsKey, this.serializePair(payload.guildId, dateKey));
		pipeline.hincrby(guildDailyKey, 'departedMembers', 1);

		const guildMetaArgs: string[] = [];
		if (payload.guildName) guildMetaArgs.push('name', payload.guildName);
		if (payload.guildIconUrl) guildMetaArgs.push('iconUrl', payload.guildIconUrl);
		if (guildMetaArgs.length > 0) {
			pipeline.hset(guildMetaKey, ...guildMetaArgs);
		}

		const memberMeta = this.mergeMemberMeta(payload.guildId, payload.userId, {
			username: payload.username,
			discriminator: payload.discriminator,
			displayName: payload.displayName,
			avatarUrl: payload.avatarUrl ?? undefined,
			isBot: payload.isBot,
			lastSeenAt: payload.timestamp.toISOString()
		});
		pipeline.hset(memberMetaKey, payload.userId, JSON.stringify(memberMeta));

		try {
			await pipeline.exec();
		} catch (error) {
			this.logger.error('Failed to enqueue member leave analytics payload', error);
		}

		const leftAt = payload.leftAt ?? payload.timestamp;

		try {
			await this.prisma.guildMember.upsert({
				where: {
					guildId_userId: {
						guildId: payload.guildId,
						userId: payload.userId
					}
				},
				update: {
					username: payload.username ?? undefined,
					discriminator: payload.discriminator ?? undefined,
					displayName: payload.displayName ?? undefined,
					avatarUrl: payload.avatarUrl ?? undefined,
					isBot: payload.isBot,
					leftAt,
					lastSeenAt: payload.timestamp
				},
				create: {
					guildId: payload.guildId,
					userId: payload.userId,
					username: payload.username ?? undefined,
					discriminator: payload.discriminator ?? undefined,
					displayName: payload.displayName ?? undefined,
					avatarUrl: payload.avatarUrl ?? undefined,
					isBot: payload.isBot,
					joinedAt: payload.joinedAt ?? null,
					leftAt,
					totalMessages: 0,
					totalVoiceMinutes: 0,
					lastSeenAt: payload.timestamp
				}
			});
		} catch (error) {
			this.logger.error('Failed to upsert guild member during leave tracking', error);
		}

		try {
			await this.prisma.memberEvent.create({
				data: {
					guildId: payload.guildId,
					userId: payload.userId,
					type: MemberEventType.LEAVE,
					occurredAt: payload.timestamp,
					metadata:
						payload.displayName || payload.username
							? { displayName: payload.displayName, username: payload.username }
							: undefined
				}
			});
		} catch (error) {
			this.logger.error('Failed to create member leave event', error);
		}
	}

	public async trackVoiceSessionStart(payload: TrackVoiceSessionStartPayload): Promise<void> {
		const config = await this.getGuildConfig(payload.guildId);
		if (!config.enabled || !config.collectVoice) return;
		if (payload.isBot && !config.includeBots) return;

		const key = this.keyVoiceSession(payload.guildId, payload.userId);
		const value = JSON.stringify({
			channelId: payload.channelId,
			startedAt: payload.startedAt.toISOString()
		});

		try {
			await this.redis.set(key, value, 'PX', 24 * 60 * 60 * 1000);
		} catch (error) {
			this.logger.error('Failed to record voice session start', error);
		}

		try {
			await this.prisma.guildChannel.upsert({
				where: {
					guildId_channelId: {
						guildId: payload.guildId,
						channelId: payload.channelId
					}
				},
				update: {
					type: 'VOICE',
					isThread: false
				},
				create: {
					guildId: payload.guildId,
					channelId: payload.channelId,
					name: undefined,
					type: 'VOICE',
					isThread: false,
					createdAt: null,
					archivedAt: null
				}
			});
		} catch (error) {
			this.logger.error('Failed to upsert voice channel during voice start tracking', error);
		}
	}

	public async trackVoiceSessionEnd(payload: TrackVoiceSessionEndPayload): Promise<void> {
		const config = await this.getGuildConfig(payload.guildId);
		if (!config.enabled || !config.collectVoice) return;
		if (payload.isBot && !config.includeBots) return;

		const key = this.keyVoiceSession(payload.guildId, payload.userId);
		let startedAt: Date | null = null;
		let channelId: string | null = payload.channelId ?? null;

		try {
			const raw = await this.redis.get(key);
			if (raw) {
				try {
					const parsed = JSON.parse(raw) as { startedAt?: string; channelId?: string };
					if (parsed.startedAt) startedAt = new Date(parsed.startedAt);
					if (!channelId && parsed.channelId) channelId = parsed.channelId;
				} catch (error) {
					this.logger.error('Failed to parse cached voice session start payload', error);
				}
			}
		} catch (error) {
			this.logger.error('Failed to load cached voice session start payload', error);
		}

		await this.redis.del(key).catch((error) => this.logger.error('Failed to clear voice session cache key', error));

		if (!startedAt) {
			startedAt = payload.endedAt;
		}

		if (payload.endedAt.getTime() <= startedAt.getTime()) {
			return;
		}

		const segments = this.splitDurationByDay(startedAt, payload.endedAt);
		const totalSeconds = segments.reduce((acc, segment) => acc + segment.seconds, 0);
		if (totalSeconds <= 0) return;

		const pipeline = this.redis.pipeline();
		const memberMetaKey = this.keyGuildMemberMeta(payload.guildId);

		for (const segment of segments) {
			const dateKey = this.getDateKey(segment.start);
			const guildDailyKey = this.keyGuildDaily(payload.guildId, dateKey);
			const memberDailyKey = this.keyGuildMemberDaily(payload.guildId, dateKey);
			const activeMembersKey = this.keyGuildActiveMembers(payload.guildId, dateKey);

			pipeline.sadd(this.pendingPairsKey, this.serializePair(payload.guildId, dateKey));
			pipeline.hincrby(guildDailyKey, 'voiceSeconds', segment.seconds);
			pipeline.hincrby(memberDailyKey, `${payload.userId}|voiceSeconds`, segment.seconds);
			pipeline.sadd(activeMembersKey, payload.userId);
		}

		const memberMeta = this.mergeMemberMeta(payload.guildId, payload.userId, {
			lastSeenAt: payload.endedAt.toISOString()
		});
		pipeline.hset(memberMetaKey, payload.userId, JSON.stringify(memberMeta));

		try {
			await pipeline.exec();
		} catch (error) {
			this.logger.error('Failed to enqueue voice session analytics payload', error);
		}

		if (channelId) {
			try {
				await this.prisma.guildChannel.upsert({
					where: {
						guildId_channelId: {
							guildId: payload.guildId,
							channelId
						}
					},
					update: {
						type: 'VOICE',
						isThread: false
					},
					create: {
						guildId: payload.guildId,
						channelId,
						name: undefined,
						type: 'VOICE',
						isThread: false,
						createdAt: null,
						archivedAt: null
					}
				});
			} catch (error) {
				this.logger.error('Failed to upsert voice channel during voice tracking', error);
			}
		}

		try {
			await this.prisma.voiceSession.create({
				data: {
					guildId: payload.guildId,
					userId: payload.userId,
					channelId,
					startedAt,
					endedAt: payload.endedAt,
					durationSeconds: totalSeconds
				}
			});
		} catch (error) {
			this.logger.error('Failed to record voice session', error);
		}
	}

	public async setGuildEnabled(guildId: string, enabled: boolean): Promise<void> {
		await this.updateGuildConfig(guildId, { enabled });
	}

	public async updateGuildConfig(
		guildId: string,
		updates: Partial<Omit<AnalyticsConfig, 'lastFlush'>>
	): Promise<AnalyticsConfig> {
		const entries = Object.entries(updates).filter(([, value]) => value !== undefined && value !== null);
		if (entries.length === 0) {
			return this.getGuildConfig(guildId);
		}

		const current = await this.getGuildConfig(guildId);
		const next: AnalyticsConfig = { ...current, ...updates };
		const key = this.keyGuildConfig(guildId);
		const redisArgs: string[] = [];

		for (const [field, value] of entries) {
			if (field === 'lastFlush') continue;
			if (typeof value === 'boolean') {
				redisArgs.push(field, value ? '1' : '0');
			}
		}

		if (redisArgs.length > 0) {
			await this.redis.hset(key, ...redisArgs);
		}

		this.upsertConfigCache(guildId, next);
		return next;
	}

	public async getGuildConfig(guildId: string): Promise<AnalyticsConfig> {
		const cached = this.configCache.get(guildId);
		if (cached && cached.expiresAt > Date.now()) {
			return cached.value;
		}

		const key = this.keyGuildConfig(guildId);
		const raw = await this.redis.hgetall(key);
		const config: AnalyticsConfig = {
			enabled: this.parseBoolean(raw.enabled, DEFAULT_ANALYTICS_CONFIG.enabled),
			collectMessages: this.parseBoolean(raw.collectMessages, DEFAULT_ANALYTICS_CONFIG.collectMessages),
			collectCommands: this.parseBoolean(raw.collectCommands, DEFAULT_ANALYTICS_CONFIG.collectCommands),
			collectVoice: this.parseBoolean(raw.collectVoice, DEFAULT_ANALYTICS_CONFIG.collectVoice),
			collectJoins: this.parseBoolean(raw.collectJoins, DEFAULT_ANALYTICS_CONFIG.collectJoins),
			collectLeaves: this.parseBoolean(raw.collectLeaves, DEFAULT_ANALYTICS_CONFIG.collectLeaves),
			countAttachments: this.parseBoolean(raw.countAttachments, DEFAULT_ANALYTICS_CONFIG.countAttachments),
			countMentions: this.parseBoolean(raw.countMentions, DEFAULT_ANALYTICS_CONFIG.countMentions),
			includeBots: this.parseBoolean(raw.includeBots, DEFAULT_ANALYTICS_CONFIG.includeBots),
			includeThreads: this.parseBoolean(raw.includeThreads, DEFAULT_ANALYTICS_CONFIG.includeThreads),
			lastFlush: raw.lastFlush ? new Date(raw.lastFlush) : null
		};

		this.upsertConfigCache(guildId, config);
		return config;
	}

	public async getGuildSummary(guildId: string): Promise<{ enabled: boolean; lastFlush: Date | null; pendingDates: string[]; config: AnalyticsConfig }> {
		const config = await this.getGuildConfig(guildId);
		const pairs = await this.redis.smembers(this.pendingPairsKey);
		const pendingDates = pairs
			.filter((pair) => pair.startsWith(`${guildId}|`))
			.map((pair) => pair.split('|')[1]);
		return {
			enabled: config.enabled,
			lastFlush: config.lastFlush,
			pendingDates,
			config
		};
	}

	public async getMemberSummary(guildId: string, userId: string, days = 7): Promise<MemberStatSummary | null> {
		const guildMember = await this.prisma.guildMember.findUnique({
			where: { guildId_userId: { guildId, userId } }
		});

		if (!guildMember) return null;

		const since = new Date();
		since.setUTCDate(since.getUTCDate() - days + 1);
		since.setUTCHours(0, 0, 0, 0);

		const dailyActivity = await this.prisma.memberDailyActivity.findMany({
			where: {
				guildId,
				userId,
				date: {
					gte: since
				}
			},
			orderBy: { date: 'desc' },
			take: days
		});

		const totalMentionCount = dailyActivity.reduce((acc, day) => acc + day.mentionCount, 0);
		const totalCommands = dailyActivity.reduce((acc, day) => acc + day.commandCount, 0);
		const totalVoiceMinutes = dailyActivity.reduce((acc, day) => acc + day.voiceMinutes, 0);

		return {
			userId,
			username: guildMember.username ?? undefined,
			displayName: guildMember.displayName,
			avatarUrl: guildMember.avatarUrl ?? undefined,
			isBot: guildMember.isBot,
			totalMessages: guildMember.totalMessages,
			totalCommands,
			totalMentionCount,
			totalVoiceMinutes: guildMember.totalVoiceMinutes ?? totalVoiceMinutes,
			firstSeenAt: guildMember.joinedAt,
			lastSeenAt: guildMember.lastSeenAt,
			dailyBreakdown: dailyActivity.map((day) => ({
				date: day.date,
				messageCount: day.messageCount,
				commandCount: day.commandCount,
				mentionCount: day.mentionCount,
				voiceMinutes: day.voiceMinutes
			}))
		};
	}

	public async getGuildOverview(guildId: string, days = 7): Promise<GuildOverviewSummary | null> {
		const guild = await this.prisma.guild.findUnique({
			where: { id: guildId }
		});

		if (!guild) return null;

		const config = await this.getGuildConfig(guildId);

		const since = new Date();
		since.setUTCDate(since.getUTCDate() - days + 1);
		since.setUTCHours(0, 0, 0, 0);

		const dailyStats = await this.prisma.dailyGuildStat.findMany({
			where: {
				guildId,
				date: {
					gte: since
				}
			},
			orderBy: { date: 'desc' },
			take: days
		});

		const topMembers = await this.prisma.memberDailyActivity.groupBy({
			by: ['userId'],
			where: {
				guildId,
				date: {
					gte: since
				}
			},
			_sum: {
				messageCount: true,
				commandCount: true,
				voiceMinutes: true
			},
			orderBy: {
				_sum: {
					messageCount: 'desc'
				}
			},
			take: 5
		});

		const memberDetails = await this.prisma.guildMember.findMany({
			where: {
				guildId,
				userId: {
					in: topMembers.map((entry) => entry.userId)
				}
			}
		});

		const topChannels = await this.prisma.channelDailyActivity.groupBy({
			by: ['channelId'],
			where: {
				guildId,
				date: {
					gte: since
				}
			},
			_sum: {
				messageCount: true,
				commandCount: true
			},
			orderBy: {
				_sum: {
					messageCount: 'desc'
				}
			},
			take: 5
		});

		const channelDetails = await this.prisma.guildChannel.findMany({
			where: {
				guildId,
				channelId: {
					in: topChannels.map((entry) => entry.channelId)
				}
			}
		});

		const messageCount = dailyStats.reduce((acc, day) => acc + day.messageCount, 0);
		const commandCount = dailyStats.reduce((acc, day) => acc + day.commandCount, 0);
		const activeMembers = dailyStats.reduce((acc, day) => Math.max(acc, day.activeMembers), 0);
		const voiceMinutes = dailyStats.reduce((acc, day) => acc + day.voiceMinutes, 0);
		const newMembers = dailyStats.reduce((acc, day) => acc + day.newMembers, 0);
		const departedMembers = dailyStats.reduce((acc, day) => acc + day.departedMembers, 0);

		return {
			guildId,
			guildName: guild.name,
			guildIconUrl: guild.iconUrl,
			enabled: config.enabled,
			lastFlush: config.lastFlush,
			messageCount,
			commandCount,
			activeMembers,
			voiceMinutes,
			newMembers,
			departedMembers,
			recentDays: dailyStats.map((day) => ({
				date: day.date,
				messageCount: day.messageCount,
				commandCount: day.commandCount,
				activeMembers: day.activeMembers,
				voiceMinutes: day.voiceMinutes,
				newMembers: day.newMembers,
				departedMembers: day.departedMembers
			})),
			topMembers: topMembers.map((entry) => {
				const detail = memberDetails.find((member) => member.userId === entry.userId);
				return {
					userId: entry.userId,
					username: detail?.username ?? undefined,
					displayName: detail?.displayName ?? undefined,
					messages: entry._sum.messageCount ?? 0,
					commands: entry._sum.commandCount ?? 0,
					voiceMinutes: entry._sum.voiceMinutes ?? 0
				};
			}),
			topChannels: topChannels.map((entry) => {
				const detail = channelDetails.find((channel) => channel.channelId === entry.channelId);
				return {
					channelId: entry.channelId,
					name: detail?.name ?? undefined,
					messages: entry._sum.messageCount ?? 0,
					commands: entry._sum.commandCount ?? 0
				};
			})
		};
	}

	public async getGuildMemberFlow(guildId: string, days = 14): Promise<MemberFlowSummary | null> {
		const guild = await this.prisma.guild.findUnique({
			where: { id: guildId }
		});

		if (!guild) return null;

		const since = new Date();
		since.setUTCDate(since.getUTCDate() - days + 1);
		since.setUTCHours(0, 0, 0, 0);

		const dailyStats = await this.prisma.dailyGuildStat.findMany({
			where: {
				guildId,
				date: {
					gte: since
				}
			},
			orderBy: { date: 'desc' },
			take: days
		});

		dailyStats.sort((a, b) => a.date.getTime() - b.date.getTime());

		const totalMembers = await this.prisma.guildMember.count({
			where: {
				guildId,
				leftAt: null
			}
		});

		const totalJoins = dailyStats.reduce((acc, day) => acc + day.newMembers, 0);
		const totalLeaves = dailyStats.reduce((acc, day) => acc + day.departedMembers, 0);

		return {
			guildId,
			guildName: guild.name,
			guildIconUrl: guild.iconUrl,
			totalMembers,
			totalJoins,
			totalLeaves,
			recentDays: dailyStats.map((day) => ({
				date: day.date,
				newMembers: day.newMembers,
				departedMembers: day.departedMembers
			})),
			timezone: 'UTC'
		};
	}

	public async getGuildMessageSnapshot(guildId: string, lookbackDays = 7): Promise<GuildMessageSnapshot | null> {
		const guild = await this.prisma.guild.findUnique({
			where: { id: guildId }
		});

		if (!guild) return null;

		const normalizedLookback = Math.min(Math.max(lookbackDays, 1), 30);
		const maxWindow = 30;
		const since = new Date();
		since.setUTCDate(since.getUTCDate() - maxWindow + 1);
		since.setUTCHours(0, 0, 0, 0);

		const dailyStats = await this.prisma.dailyGuildStat.findMany({
			where: {
				guildId,
				date: {
					gte: since
				}
			},
			orderBy: { date: 'asc' }
		});

		const now = new Date();
		now.setUTCHours(0, 0, 0, 0);

		const sumFor = (days: number, selector: (day: typeof dailyStats[number]) => number) => {
			const cutoff = new Date(now);
			cutoff.setUTCDate(cutoff.getUTCDate() - (days - 1));
			return dailyStats.reduce((total, entry) => {
				if (entry.date < cutoff) return total;
				return total + selector(entry);
			}, 0);
		};

		const totalMessages = sumFor(normalizedLookback, (day) => day.messageCount);
		const messageTotals = {
			'1d': sumFor(1, (day) => day.messageCount),
			'7d': sumFor(Math.min(7, maxWindow), (day) => day.messageCount),
			'30d': sumFor(maxWindow, (day) => day.messageCount)
		};
		const voiceTotals = {
			'1d': sumFor(1, (day) => day.voiceMinutes),
			'7d': sumFor(Math.min(7, maxWindow), (day) => day.voiceMinutes),
			'30d': sumFor(maxWindow, (day) => day.voiceMinutes)
		};

		const topMemberGroups = await this.prisma.memberDailyActivity.groupBy({
			by: ['userId'],
			where: {
				guildId,
				date: {
					gte: since
				}
			},
			_sum: {
				messageCount: true
			},
			orderBy: {
				_sum: {
					messageCount: 'desc'
				}
			},
			take: 3
		});

		const memberDetails = topMemberGroups.length
			? await this.prisma.guildMember.findMany({
				where: {
					guildId,
					userId: {
						in: topMemberGroups.map((entry) => entry.userId)
					}
				}
			})
			: [];

		const topChannelGroups = await this.prisma.channelDailyActivity.groupBy({
			by: ['channelId'],
			where: {
				guildId,
				date: {
					gte: since
				}
			},
			_sum: {
				messageCount: true
			},
			orderBy: {
				_sum: {
					messageCount: 'desc'
				}
			},
			take: 3
		});

		const channelDetails = topChannelGroups.length
			? await this.prisma.guildChannel.findMany({
				where: {
					guildId,
					channelId: {
						in: topChannelGroups.map((entry) => entry.channelId)
					}
				}
			})
			: [];

		return {
			guildId,
			guildName: guild.name,
			guildIconUrl: guild.iconUrl,
			lookbackDays: normalizedLookback,
			totalMessages,
			messageTotals,
			voiceTotals,
			topMembers: topMemberGroups.map((entry) => {
				const detail = memberDetails.find((member) => member.userId === entry.userId);
				return {
					userId: entry.userId,
					username: detail?.username ?? undefined,
					displayName: detail?.displayName ?? undefined,
					messages: entry._sum.messageCount ?? 0
				};
			}),
			topChannels: topChannelGroups.map((entry) => {
				const detail = channelDetails.find((channel) => channel.channelId === entry.channelId);
				return {
					channelId: entry.channelId,
					name: detail?.name ?? undefined,
					messages: entry._sum.messageCount ?? 0
				};
			}),
			timezone: 'UTC'
		};
	}

	public async getVoiceActivitySummary(guildId: string, days = 7): Promise<VoiceActivitySummary | null> {
		const guild = await this.prisma.guild.findUnique({
			where: { id: guildId }
		});

		if (!guild) return null;

		const lookbackDays = Math.min(Math.max(days, 1), 30);
		const since = new Date();
		since.setUTCDate(since.getUTCDate() - lookbackDays + 1);
		since.setUTCHours(0, 0, 0, 0);

		const dailyStats = await this.prisma.dailyGuildStat.findMany({
			where: {
				guildId,
				date: {
					gte: since
				}
			},
			orderBy: { date: 'asc' }
		});

		const totalVoiceMinutes = dailyStats.reduce((acc, day) => acc + day.voiceMinutes, 0);

		const topMemberGroups = await this.prisma.memberDailyActivity.groupBy({
			by: ['userId'],
			where: {
				guildId,
				date: {
					gte: since
				}
			},
			_sum: {
				voiceMinutes: true
			},
			orderBy: {
				_sum: {
					voiceMinutes: 'desc'
				}
			},
			take: 5
		});

		const memberDetails = topMemberGroups.length
			? await this.prisma.guildMember.findMany({
				where: {
					guildId,
					userId: {
						in: topMemberGroups.map((entry) => entry.userId)
					}
				}
			})
			: [];

		const topChannelGroups = await this.prisma.voiceSession.groupBy({
			by: ['channelId'],
			where: {
				guildId,
				startedAt: {
					gte: since
				}
			},
			_sum: {
				durationSeconds: true
			},
			orderBy: {
				_sum: {
					durationSeconds: 'desc'
				}
			},
			take: 5
		});

		const channelIds = topChannelGroups.map((entry) => entry.channelId).filter((id): id is string => Boolean(id));
		const channelDetails = channelIds.length
			? await this.prisma.guildChannel.findMany({
				where: {
					guildId,
					channelId: {
						in: channelIds
					}
				}
			})
			: [];

		return {
			guildId,
			guildName: guild.name,
			guildIconUrl: guild.iconUrl,
			lookbackDays,
			totalVoiceMinutes,
			recentDays: dailyStats.map((day) => ({
				date: day.date,
				voiceMinutes: day.voiceMinutes
			})),
			topMembers: topMemberGroups
				.filter((entry) => (entry._sum.voiceMinutes ?? 0) > 0)
				.map((entry) => {
					const detail = memberDetails.find((member) => member.userId === entry.userId);
					return {
						userId: entry.userId,
						username: detail?.username ?? undefined,
						displayName: detail?.displayName ?? undefined,
						voiceMinutes: entry._sum.voiceMinutes ?? 0
					};
				}),
			topChannels: topChannelGroups
				.filter((entry) => (entry._sum.durationSeconds ?? 0) > 0 && entry.channelId)
				.map((entry) => {
					const detail = channelDetails.find((channel) => channel.channelId === entry.channelId);
					const minutes = Math.round((entry._sum.durationSeconds ?? 0) / 60);
					return {
						channelId: entry.channelId ?? 'unknown',
						name: detail?.name ?? undefined,
						voiceMinutes: minutes
					};
				}),
			timezone: 'UTC'
		};
	}

	public async getCommandUsageSummary(guildId: string, days = 7): Promise<CommandUsageSummary | null> {
		const guild = await this.prisma.guild.findUnique({
			where: { id: guildId }
		});

		if (!guild) {
			return null;
		}

		const lookbackDays = Math.min(Math.max(days, 1), 30);
		const since = new Date();
		since.setUTCDate(since.getUTCDate() - lookbackDays + 1);
		since.setUTCHours(0, 0, 0, 0);

		const dailyStats = await this.prisma.dailyGuildStat.findMany({
			where: {
				guildId,
				date: {
					gte: since
				}
			},
			orderBy: { date: 'asc' }
		});

		const totalCommands = dailyStats.reduce((acc: number, day) => acc + day.commandCount, 0);

		const topCommandRecords = await this.prisma.commandStat.findMany({
			where: { guildId },
			orderBy: [
				{ uses: 'desc' },
				{ lastUsedAt: 'desc' }
			],
			take: 5
		});

		const topCommandUsers = await this.prisma.memberDailyActivity.groupBy({
			by: ['userId'],
			where: {
				guildId,
				date: {
					gte: since
				}
			},
			_sum: {
				commandCount: true
			},
			orderBy: {
				_sum: {
					commandCount: 'desc'
				}
			},
			take: 5
		});

		const memberDetails = topCommandUsers.length
			? await this.prisma.guildMember.findMany({
				where: {
					guildId,
					userId: {
						in: topCommandUsers.map((entry) => entry.userId)
					}
				}
			})
			: [];

		return {
			guildId,
			guildName: guild.name,
			guildIconUrl: guild.iconUrl,
			lookbackDays,
			totalCommands,
			recentDays: dailyStats.map((day) => ({
				date: day.date,
				commandCount: day.commandCount
			})),
			topCommands: topCommandRecords.map((record) => ({
				commandName: record.commandName,
				uses: record.uses,
				lastUsedAt: record.lastUsedAt ?? null
			})),
			topUsers: topCommandUsers
				.filter((entry) => (entry._sum.commandCount ?? 0) > 0)
				.map((entry) => {
					const detail = memberDetails.find((member) => member.userId === entry.userId);
					return {
						userId: entry.userId,
						username: detail?.username ?? undefined,
						displayName: detail?.displayName ?? undefined,
						commandCount: entry._sum.commandCount ?? 0
					};
				}),
			timezone: 'UTC'
		};
	}

	public async flushPending(): Promise<AnalyticsFlushResult> {
		if (this.isFlushing) {
			return {
				processedPairs: 0,
				guilds: 0,
				messages: 0,
				commands: 0,
				members: 0,
				channels: 0,
				skipped: true
			};
		}

		this.isFlushing = true;
		const result: AnalyticsFlushResult = {
			processedPairs: 0,
			guilds: 0,
			messages: 0,
			commands: 0,
			members: 0,
			channels: 0,
			skipped: false
		};

		try {
			const pairs = await this.redis.smembers(this.pendingPairsKey);
			if (pairs.length === 0) {
				return result;
			}

			const processedGuilds = new Set<string>();

			for (const pair of pairs) {
				const [guildId, dateKey] = pair.split('|');
				if (!guildId || !dateKey) continue;

				try {
					const persistContext = await this.collectPersistContext(guildId, dateKey);
					if (!persistContext) continue;

					await this.persistDaily(persistContext);
					await this.redis.del(
						this.keyGuildDaily(guildId, dateKey),
						this.keyGuildMemberDaily(guildId, dateKey),
						this.keyGuildChannelDaily(guildId, dateKey),
						this.keyGuildCommandDaily(guildId, dateKey),
						this.keyGuildActiveMembers(guildId, dateKey)
					);
					await this.redis.srem(this.pendingPairsKey, pair);
					await this.setLastFlush(guildId, new Date());

					result.processedPairs += 1;
					processedGuilds.add(guildId);
					result.messages += persistContext.guildMessageCount;
					result.commands += persistContext.guildCommandCount;
					result.members += persistContext.memberStats.size;
					result.channels += persistContext.channelStats.size;
				} catch (error) {
					this.logger.error(`Failed to persist analytics for pair ${pair}`, error);
				}
			}

			result.guilds = processedGuilds.size;
			return result;
		} finally {
			this.isFlushing = false;
		}
	}

	private async collectPersistContext(guildId: string, dateKey: string): Promise<PersistContext | null> {
		const pipeline = this.redis.pipeline();
		pipeline.hgetall(this.keyGuildDaily(guildId, dateKey));
		pipeline.hgetall(this.keyGuildMemberDaily(guildId, dateKey));
		pipeline.hgetall(this.keyGuildChannelDaily(guildId, dateKey));
		pipeline.hgetall(this.keyGuildCommandDaily(guildId, dateKey));
		pipeline.smembers(this.keyGuildActiveMembers(guildId, dateKey));
		pipeline.hgetall(this.keyGuildMeta(guildId));
		const execResult = await pipeline.exec();
		if (!execResult) return null;

		const [guildDailyRaw, memberDailyRaw, channelDailyRaw, commandDailyRaw, activeMembersRaw, guildMetaRaw] = execResult.map(([, value]) => value) as [Record<string, string>, Record<string, string>, Record<string, string>, Record<string, string>, string[], Record<string, string>];

		if (!guildDailyRaw || Object.keys(guildDailyRaw).length === 0) {
			return {
				guildId,
				dateKey,
				guildName: guildMetaRaw?.name,
				guildIconUrl: guildMetaRaw?.iconUrl,
				guildMessageCount: 0,
				guildCommandCount: 0,
				guildVoiceSeconds: 0,
				newMembers: 0,
				departedMembers: 0,
				attachmentCount: 0,
				mentionCount: 0,
				activeMembersCount: activeMembersRaw?.length ?? 0,
				memberStats: new Map(),
				memberMeta: new Map(),
				channelStats: new Map(),
				channelMeta: new Map(),
				commandStats: new Map()
			};
		}

		const guildMessageCount = Number(guildDailyRaw.messageCount ?? 0);
		const guildCommandCount = Number(guildDailyRaw.commandCount ?? 0);
		const guildVoiceSeconds = Number(guildDailyRaw.voiceSeconds ?? 0);
		const newMembers = Number(guildDailyRaw.newMembers ?? 0);
		const departedMembers = Number(guildDailyRaw.departedMembers ?? 0);
		const attachmentCount = Number(guildDailyRaw.attachmentCount ?? 0);
		const mentionCount = Number(guildDailyRaw.mentionCount ?? 0);

		const memberStats = this.parseMemberStats(memberDailyRaw);
		const channelStats = this.parseChannelStats(channelDailyRaw);
		const commandStats = this.parseCommandStats(commandDailyRaw);

		const memberIds = [...memberStats.keys()];
		const channelIds = [...channelStats.keys()];

		const memberMetaValues = memberIds.length
			? await this.redis.hmget(this.keyGuildMemberMeta(guildId), ...memberIds)
			: [];
		const channelMetaValues = channelIds.length
			? await this.redis.hmget(this.keyGuildChannelMeta(guildId), ...channelIds)
			: [];

		const memberMeta = new Map<string, MemberMeta>();
		memberIds.forEach((id, index) => {
			const raw = memberMetaValues[index];
			if (raw) {
				try {
					memberMeta.set(id, JSON.parse(raw) as MemberMeta);
				} catch (error) {
					this.logger.error(`Failed to parse member meta for ${id}`, error);
				}
			}
		});

		const channelMeta = new Map<string, ChannelMeta>();
		channelIds.forEach((id, index) => {
			const raw = channelMetaValues[index];
			if (raw) {
				try {
					channelMeta.set(id, JSON.parse(raw) as ChannelMeta);
				} catch (error) {
					this.logger.error(`Failed to parse channel meta for ${id}`, error);
				}
			}
		});

		const activeMembersSet = new Set<string>(activeMembersRaw ?? []);
		for (const id of memberStats.keys()) activeMembersSet.add(id);
		const activeMembersCount = activeMembersSet.size;

		return {
			guildId,
			dateKey,
			guildName: guildMetaRaw?.name,
			guildIconUrl: guildMetaRaw?.iconUrl,
			guildMessageCount,
			guildCommandCount,
			guildVoiceSeconds,
			newMembers,
			departedMembers,
			attachmentCount,
			mentionCount,
			activeMembersCount,
			memberStats,
			memberMeta,
			channelStats,
			channelMeta,
			commandStats
		};
	}

	private parseMemberStats(hash: Record<string, string>): Map<string, RedisMemberStats> {
		const map = new Map<string, RedisMemberStats>();
		for (const [field, value] of Object.entries(hash ?? {})) {
			const [id, metric] = field.split('|');
			if (!id || !metric) continue;
			if (metric === '__placeholder__') continue;
			const bucket = map.get(id) ?? {};
			bucket[metric as keyof RedisMemberStats] = (bucket[metric as keyof RedisMemberStats] ?? 0) + Number(value ?? 0);
			map.set(id, bucket);
		}
		return map;
	}

	private parseChannelStats(hash: Record<string, string>): Map<string, RedisChannelStats> {
		const map = new Map<string, RedisChannelStats>();
		for (const [field, value] of Object.entries(hash ?? {})) {
			const [id, metric] = field.split('|');
			if (!id || !metric) continue;
			if (metric === '__placeholder__') continue;
			const bucket = map.get(id) ?? {};
			bucket[metric as keyof RedisChannelStats] = (bucket[metric as keyof RedisChannelStats] ?? 0) + Number(value ?? 0);
			map.set(id, bucket);
		}
		return map;
	}

	private parseCommandStats(hash: Record<string, string>): Map<string, number> {
		const map = new Map<string, number>();
		for (const [field, value] of Object.entries(hash ?? {})) {
			if (field === '__placeholder__') continue;
			map.set(field, Number(value ?? 0));
		}
		return map;
	}

	private async persistDaily(context: PersistContext): Promise<void> {
		if (
			context.guildMessageCount === 0 &&
			context.guildCommandCount === 0 &&
			context.guildVoiceSeconds === 0 &&
			context.newMembers === 0 &&
			context.departedMembers === 0 &&
			context.memberStats.size === 0 &&
			context.channelStats.size === 0 &&
			context.commandStats.size === 0
		)
			return;

		const date = new Date(`${context.dateKey}T00:00:00.000Z`);
		const guildVoiceMinutes = Math.round(context.guildVoiceSeconds / 60);

		await this.prisma.$transaction(async (tx) => {
			await tx.guild.upsert({
				where: { id: context.guildId },
				update: {
					name: context.guildName ?? undefined,
					iconUrl: context.guildIconUrl ?? undefined
				},
				create: {
					id: context.guildId,
					name: context.guildName ?? undefined,
					iconUrl: context.guildIconUrl ?? undefined
				}
			});

			await tx.dailyGuildStat.upsert({
				where: {
					guildId_date: {
						guildId: context.guildId,
						date
					}
				},
				update: {
					messageCount: { increment: context.guildMessageCount },
					commandCount: { increment: context.guildCommandCount },
					activeMembers: context.activeMembersCount,
					reactionCount: { increment: context.mentionCount },
					departedMembers: { increment: context.departedMembers },
					newMembers: { increment: context.newMembers },
					voiceMinutes: { increment: guildVoiceMinutes }
				},
				create: {
					guildId: context.guildId,
					date,
					messageCount: context.guildMessageCount,
					commandCount: context.guildCommandCount,
					activeMembers: context.activeMembersCount,
					reactionCount: context.mentionCount,
					departedMembers: context.departedMembers,
					newMembers: context.newMembers,
					voiceMinutes: guildVoiceMinutes
				}
			});

			for (const [userId, stats] of context.memberStats) {
				const meta = context.memberMeta.get(userId) ?? {};
				const lastSeenAt = meta.lastSeenAt ? new Date(meta.lastSeenAt) : new Date();
				const joinedAt = meta.joinedAt ? new Date(meta.joinedAt) : undefined;
				const voiceMinutes = Math.round((stats.voiceSeconds ?? 0) / 60);

				await tx.guildMember.upsert({
					where: {
						guildId_userId: {
							guildId: context.guildId,
							userId
						}
					},
					update: {
						username: meta.username ?? undefined,
						discriminator: meta.discriminator ?? undefined,
						displayName: meta.displayName ?? undefined,
						avatarUrl: meta.avatarUrl ?? undefined,
						isBot: meta.isBot ?? false,
						lastSeenAt,
						totalMessages: { increment: stats.messageCount ?? 0 },
						totalVoiceMinutes: { increment: voiceMinutes }
					},
					create: {
						guildId: context.guildId,
						userId,
						username: meta.username ?? undefined,
						discriminator: meta.discriminator ?? undefined,
						displayName: meta.displayName ?? undefined,
						avatarUrl: meta.avatarUrl ?? undefined,
						isBot: meta.isBot ?? false,
						joinedAt: joinedAt ?? null,
						leftAt: null,
						totalMessages: stats.messageCount ?? 0,
						totalVoiceMinutes: voiceMinutes,
						lastSeenAt
					}
				});

				await tx.memberDailyActivity.upsert({
					where: {
						guildId_userId_date: {
							guildId: context.guildId,
							userId,
							date
						}
					},
					update: {
						messageCount: { increment: stats.messageCount ?? 0 },
						commandCount: { increment: stats.commandCount ?? 0 },
						reactionsGiven: { increment: 0 },
						reactionsReceived: { increment: 0 },
						mentionCount: { increment: stats.mentionCount ?? 0 },
						voiceMinutes: { increment: voiceMinutes }
					},
					create: {
						guildId: context.guildId,
						userId,
						date,
						messageCount: stats.messageCount ?? 0,
						commandCount: stats.commandCount ?? 0,
						reactionsGiven: 0,
						reactionsReceived: 0,
						mentionCount: stats.mentionCount ?? 0,
						voiceMinutes: voiceMinutes
					}
				});
			}

			for (const [channelId, stats] of context.channelStats) {
				const meta = context.channelMeta.get(channelId);
				await tx.guildChannel.upsert({
					where: {
						guildId_channelId: {
							guildId: context.guildId,
							channelId
						}
					},
					update: {
						name: meta?.name ?? undefined,
						type: meta?.type ?? 'UNKNOWN',
						isThread: meta?.isThread ?? false,
						archivedAt: null
					},
					create: {
						guildId: context.guildId,
						channelId,
						name: meta?.name ?? undefined,
						type: meta?.type ?? 'UNKNOWN',
						isThread: meta?.isThread ?? false,
						createdAt: null,
						archivedAt: null
					}
				});

				await tx.channelDailyActivity.upsert({
					where: {
						guildId_channelId_date: {
							guildId: context.guildId,
							channelId,
							date
						}
					},
					update: {
						messageCount: { increment: stats.messageCount ?? 0 },
						commandCount: { increment: stats.commandCount ?? 0 },
						reactionCount: { increment: 0 },
						activeMembers: 0
					},
					create: {
						guildId: context.guildId,
						channelId,
						date,
						messageCount: stats.messageCount ?? 0,
						commandCount: stats.commandCount ?? 0,
						reactionCount: 0,
						activeMembers: 0
					}
				});
			}

			for (const [commandName, uses] of context.commandStats) {
				if (!commandName || uses === 0) continue;
				const existing = await tx.commandStat.findFirst({
					where: {
						guildId: context.guildId,
						commandName
					}
				});

				if (existing) {
					await tx.commandStat.update({
						where: { id: existing.id },
						data: {
							uses: { increment: uses },
							lastUsedAt: new Date()
						}
					});
				} else {
					await tx.commandStat.create({
						data: {
							guildId: context.guildId,
							commandName,
							uses,
							lastUsedAt: new Date()
						}
					});
				}
			}
		});
	}

	private async setLastFlush(guildId: string, date: Date): Promise<void> {
		await this.redis.hset(this.keyGuildConfig(guildId), 'lastFlush', date.toISOString());
		const cached = this.configCache.get(guildId);
		if (cached) {
			cached.value.lastFlush = date;
			cached.expiresAt = Date.now() + this.configTtlMs;
		}
	}

	private upsertConfigCache(guildId: string, config: AnalyticsConfig): void {
		this.configCache.set(guildId, {
			value: config,
			expiresAt: Date.now() + this.configTtlMs
		});
	}

	private parseBoolean(value: string | undefined, fallback: boolean): boolean {
		if (value === undefined || value === null) return fallback;
		if (value === '1') return true;
		if (value === '0') return false;
		if (value.length === 0) return fallback;
		return value.toLowerCase() === 'true';
	}

	private mapChannelType(type: DiscordChannelType): PrismaChannelType {
		switch (type) {
			case DiscordChannelType.GuildText:
			case DiscordChannelType.GuildAnnouncement:
			case DiscordChannelType.GuildDirectory:
				return 'TEXT';
			case DiscordChannelType.GuildVoice:
				return 'VOICE';
			case DiscordChannelType.GuildStageVoice:
				return 'STAGE';
			case DiscordChannelType.GuildCategory:
				return 'CATEGORY';
			case DiscordChannelType.PublicThread:
			case DiscordChannelType.PrivateThread:
			case DiscordChannelType.AnnouncementThread:
				return 'THREAD';
			case DiscordChannelType.GuildForum:
			case DiscordChannelType.GuildMedia:
				return 'FORUM';
			default:
				return 'UNKNOWN';
		}
	}

	private isThreadChannel(type: DiscordChannelType | null | undefined): boolean {
		switch (type) {
			case DiscordChannelType.PublicThread:
			case DiscordChannelType.PrivateThread:
			case DiscordChannelType.AnnouncementThread:
				return true;
			default:
				return false;
		}
	}

	private serializePair(guildId: string, dateKey: string): string {
		return `${guildId}|${dateKey}`;
	}

	private mergeMemberMeta(guildId: string, userId: string, partial: MemberMeta): MemberMeta {
		const key = `${guildId}|${userId}`;
		const existing = this.memberMetaCache.get(key) ?? {};
		const merged: MemberMeta = { ...existing };

		if (partial.username !== undefined) merged.username = partial.username;
		if (partial.discriminator !== undefined) merged.discriminator = partial.discriminator;
		if (partial.displayName !== undefined) merged.displayName = partial.displayName;
		if (partial.avatarUrl !== undefined) merged.avatarUrl = partial.avatarUrl;
		if (partial.isBot !== undefined) merged.isBot = partial.isBot;
		if (partial.joinedAt) merged.joinedAt = partial.joinedAt;
		if (partial.lastSeenAt) merged.lastSeenAt = partial.lastSeenAt;

		this.memberMetaCache.set(key, merged);
		return merged;
	}

	private splitDurationByDay(start: Date, end: Date): Array<{ start: Date; end: Date; seconds: number }> {
		const ranges: Array<{ start: Date; end: Date; seconds: number }> = [];
		let cursor = new Date(start);
		const endTime = end.getTime();

		while (cursor.getTime() < endTime) {
			const nextDay = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate() + 1));
			const segmentEndMillis = Math.min(nextDay.getTime(), endTime);
			const seconds = Math.max(0, Math.floor((segmentEndMillis - cursor.getTime()) / 1000));
			if (seconds > 0) {
				ranges.push({ start: new Date(cursor), end: new Date(segmentEndMillis), seconds });
			}
			cursor = new Date(segmentEndMillis);
		}

		return ranges;
	}

	private getDateKey(date: Date): string {
		const year = date.getUTCFullYear();
		const month = (date.getUTCMonth() + 1).toString().padStart(2, '0');
		const day = date.getUTCDate().toString().padStart(2, '0');
		return `${year}-${month}-${day}`;
	}

	private keyGuildDaily(guildId: string, dateKey: string): string {
		return `analytics:guild:${guildId}:daily:${dateKey}`;
	}

	private keyGuildMemberDaily(guildId: string, dateKey: string): string {
		return `analytics:guild:${guildId}:daily:${dateKey}:members`;
	}

	private keyGuildChannelDaily(guildId: string, dateKey: string): string {
		return `analytics:guild:${guildId}:daily:${dateKey}:channels`;
	}

	private keyGuildCommandDaily(guildId: string, dateKey: string): string {
		return `analytics:guild:${guildId}:daily:${dateKey}:commands`;
	}

	private keyGuildActiveMembers(guildId: string, dateKey: string): string {
		return `analytics:guild:${guildId}:daily:${dateKey}:active-members`;
	}

	private keyGuildMeta(guildId: string): string {
		return `analytics:guild:${guildId}:meta`;
	}

	private keyGuildMemberMeta(guildId: string): string {
		return `analytics:guild:${guildId}:members:meta`;
	}

	private keyGuildChannelMeta(guildId: string): string {
		return `analytics:guild:${guildId}:channels:meta`;
	}

	private keyVoiceSession(guildId: string, userId: string): string {
		return `analytics:guild:${guildId}:voice-session:${userId}`;
	}

	private keyGuildConfig(guildId: string): string {
		return `analytics:guild:${guildId}:config`;
	}

}

export default AnalyticsManager;
