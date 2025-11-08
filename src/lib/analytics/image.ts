import { createCanvas, GlobalFonts, loadImage, type SKRSContext2D } from '@napi-rs/canvas';
import { join } from 'node:path';
import type {
	CommandUsageSummary,
	GuildMessageSnapshot,
	GuildOverviewSummary,
	MemberFlowSummary,
	MemberStatSummary,
	VoiceActivitySummary
} from './manager';
import { rootDir } from '../constants';

const interFontPath = join(rootDir, 'assets', 'fonts', 'Inter-SemiBold.otf');

try {
	GlobalFonts.registerFromPath(interFontPath, 'Inter');
} catch {
	// Ignore registration errors (already registered / missing file) to avoid crashing image generation.
}

const numberFormatter = new Intl.NumberFormat('en-US');
const compactFormatter = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
const dateFormatter = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
const longDateFormatter = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

type ChartArea = {
	x: number;
	y: number;
	width: number;
	height: number;
};

type MemberChartPoint = {
	date: Date;
	messageCount: number;
	commandCount: number;
	voiceMinutes: number;
};

type GuildChartPoint = {
	date: Date;
	messageCount: number;
	commandCount: number;
	voiceMinutes: number;
};

interface AxisScale {
	max: number;
	step: number;
}

type FillInput = string | ReturnType<SKRSContext2D['createLinearGradient']> | ReturnType<SKRSContext2D['createRadialGradient']>;

export async function renderMemberStatsCard(summary: MemberStatSummary, days: number): Promise<Buffer> {
	const width = 900;
	const height = 500;
	const canvas = createCanvas(width, height);
	const ctx = canvas.getContext('2d');

	drawBackground(ctx, width, height);

	let avatarImage: Awaited<ReturnType<typeof loadImage>> | null = null;
	if (summary.avatarUrl) {
		try {
			avatarImage = await loadImage(summary.avatarUrl);
		} catch {
			avatarImage = null;
		}
	}

	const avatarSize = 88;
	const avatarX = 40;
	const avatarY = 36;
	if (avatarImage) {
		drawAvatar(ctx, avatarImage, avatarX, avatarY, avatarSize);
	}

	const titleY = 68;
	const titleX = avatarImage ? avatarX + avatarSize + 24 : 40;
	drawTitle(ctx, titleX, titleY, `${summary.displayName ?? summary.username ?? 'Member'} Activity`);

	const subtitle = `Last ${days} day${days === 1 ? '' : 's'}`;
	const subtitleY = titleY + 32;
	drawSubtitle(ctx, titleX, subtitleY, subtitle);

	const statsPaddingX = 48;
	const statGap = 24;
	const statHeight = 72;

	const metaEntries: Array<{ label: string; value: Date; accent: string }> = [];
	if (summary.lastSeenAt) {
		metaEntries.push({ label: 'Last Seen', value: summary.lastSeenAt, accent: '#38bdf8' });
	}
	if (summary.firstSeenAt) {
		metaEntries.push({ label: 'Joined', value: summary.firstSeenAt, accent: '#22c55e' });
	}

	const metaSpacing = 14;
	const metaHeight = 52;
	const metaStartY = avatarImage ? avatarY : 36;
	let metaBottom = 0;
	let metaColumnWidth = 0;

	if (metaEntries.length) {
		const valueTexts = metaEntries.map((entry) => formatTimestamp(entry.value));
		metaColumnWidth = Math.max(...metaEntries.map((entry, index) => calculateMetaPillWidth(ctx, entry.label, valueTexts[index])));
	}

	const metaX = metaEntries.length ? width - statsPaddingX - metaColumnWidth : 0;
	let metaY = metaStartY;
	for (const entry of metaEntries) {
		drawMeta(ctx, metaX, metaY, entry.label, entry.value, entry.accent);
		metaBottom = metaY + metaHeight;
		metaY += metaHeight + metaSpacing;
	}

	const headerBottom = Math.max(
		subtitleY + 12,
		avatarImage ? avatarY + avatarSize : 0,
		metaEntries.length ? metaBottom : 0
	);

	const cardTop = headerBottom + 28;
	const statWidth = (width - statsPaddingX * 2 - statGap * 3) / 4;

	for (let i = 0; i < 4; i++) {
		const x = statsPaddingX + i * (statWidth + statGap);
		if (i === 0) {
			drawStatBox(ctx, x, cardTop, statWidth, statHeight, 'Messages', summary.totalMessages, '#3b82f6');
		} else if (i === 1) {
			drawStatBox(ctx, x, cardTop, statWidth, statHeight, 'Commands', summary.totalCommands, '#a855f7');
		} else if (i === 2) {
			drawStatBox(ctx, x, cardTop, statWidth, statHeight, 'Mentions', summary.totalMentionCount, '#f97316');
		} else {
			drawStatBox(ctx, x, cardTop, statWidth, statHeight, 'Voice Minutes', summary.totalVoiceMinutes, '#22d3ee');
		}
	}

	const breakdown = [...summary.dailyBreakdown]
		.sort((a, b) => a.date.getTime() - b.date.getTime())
		.slice(-days);
	const chartArea: ChartArea = { x: statsPaddingX, y: cardTop + statHeight + 32, width: width - statsPaddingX * 2, height: 136 };
	drawMemberChart(ctx, chartArea, breakdown);

	return canvas.toBuffer('image/png');
}

export async function renderGuildStatsCard(overview: GuildOverviewSummary, days: number): Promise<Buffer> {
	const width = 960;
	const height = 720;
	const canvas = createCanvas(width, height);
	const ctx = canvas.getContext('2d');

	drawBackground(ctx, width, height);

	let guildIcon: Awaited<ReturnType<typeof loadImage>> | null = null;
	if (overview.guildIconUrl) {
		try {
			guildIcon = await loadImage(overview.guildIconUrl);
		} catch {
			guildIcon = null;
		}
	}

	const iconSize = 96;
	const iconX = 48;
	const iconY = 36;
	if (guildIcon) {
		drawAvatar(ctx, guildIcon, iconX, iconY, iconSize);
	}

	const titleX = guildIcon ? iconX + iconSize + 24 : 48;
	const titleY = guildIcon ? iconY + 40 : 68;
	drawTitle(ctx, titleX, titleY, `${overview.guildName ?? 'Server'} Analytics`);

	const subtitleY = titleY + 32;
	drawSubtitle(ctx, titleX, subtitleY, `Last ${days} day${days === 1 ? '' : 's'}`);

	let headerMetaBottom = 0;
	if (overview.lastFlush) {
		const metaWidth = calculateMetaPillWidth(ctx, 'Last Flush', formatTimestamp(overview.lastFlush));
		const metaX = width - 48 - metaWidth;
		const metaY = 36;
		drawMeta(ctx, metaX, metaY, 'Last Flush', overview.lastFlush, '#38bdf8');
		headerMetaBottom = metaY + 52;
	}

	const headerBottom = Math.max(
		subtitleY + 12,
		guildIcon ? iconY + iconSize : subtitleY + 12,
		headerMetaBottom
	);

	const statsPaddingX = 64;
	const statGap = 22;
	const statHeight = 70;
	const statWidth = (width - statsPaddingX * 2 - statGap * 2) / 3;
	const topRowY = headerBottom + 28;

	const firstRowX = (index: number) => statsPaddingX + index * (statWidth + statGap);
	drawStatBox(ctx, firstRowX(0), topRowY, statWidth, statHeight, 'Messages', overview.messageCount, '#3b82f6');
	drawStatBox(ctx, firstRowX(1), topRowY, statWidth, statHeight, 'Commands', overview.commandCount, '#a855f7');
	drawStatBox(ctx, firstRowX(2), topRowY, statWidth, statHeight, 'Voice Minutes', overview.voiceMinutes, '#22d3ee');

	const bottomRowY = topRowY + statHeight + 22;
	drawStatBox(ctx, firstRowX(0), bottomRowY, statWidth, statHeight, 'Active Members (peak)', overview.activeMembers, '#38bdf8');
	drawStatBox(ctx, firstRowX(1), bottomRowY, statWidth, statHeight, 'New Members', overview.newMembers, '#22c55e');
	drawStatBox(ctx, firstRowX(2), bottomRowY, statWidth, statHeight, 'Members Left', overview.departedMembers, '#ef4444');

	const statsBottom = bottomRowY + statHeight;
	const data = [...overview.recentDays].sort((a, b) => a.date.getTime() - b.date.getTime());
	const chartX = statsPaddingX;
	const chartWidth = width - chartX * 2;

	const activityChartArea: ChartArea = { x: chartX, y: statsBottom + 64, width: chartWidth, height: 240 };
	const activityLegendY = activityChartArea.y + activityChartArea.height + 28;
	drawGuildChart(ctx, activityChartArea, data, { y: activityLegendY });

	return canvas.toBuffer('image/png');
}

export async function renderMemberFlowCard(summary: MemberFlowSummary, days: number): Promise<Buffer> {
	const width = 960;
	const height = 600;
	const canvas = createCanvas(width, height);
	const ctx = canvas.getContext('2d');

	drawBackground(ctx, width, height);

	let guildIcon: Awaited<ReturnType<typeof loadImage>> | null = null;
	if (summary.guildIconUrl) {
		try {
			guildIcon = await loadImage(summary.guildIconUrl);
		} catch {
			guildIcon = null;
		}
	}

	const iconSize = 92;
	const iconX = 48;
	const iconY = 42;
	if (guildIcon) {
		drawAvatar(ctx, guildIcon, iconX, iconY, iconSize);
	}

	const titleX = guildIcon ? iconX + iconSize + 24 : 48;
	const titleY = guildIcon ? iconY + 42 : 70;
	const guildLabel = summary.guildName ?? 'Server Members';
	drawTitle(ctx, titleX, titleY, guildLabel);

	const subtitle = `Join & leave trend · Last ${days} day${days === 1 ? '' : 's'}`;
	drawSubtitle(ctx, titleX, titleY + 34, subtitle);

	const statWidth = 148;
	const statHeight = 74;
	const statGap = 16;
	const statsRowWidth = statWidth * 2 + statGap;
	const statsX = width - 48 - statsRowWidth;
	const statsY = iconY + 6;

	drawStatBox(ctx, statsX, statsY, statWidth, statHeight, 'Joins', summary.totalJoins, '#22c55e');
	drawStatBox(ctx, statsX + statWidth + statGap, statsY, statWidth, statHeight, 'Leaves', summary.totalLeaves, '#ef4444');

	const statsBottom = statsY + statHeight;
	const headerBottom = Math.max(guildIcon ? iconY + iconSize : titleY + 36, statsBottom);
	const chartArea: ChartArea = {
		x: 48,
		y: headerBottom + 52,
		width: width - 96,
		height: 260
	};

	const data = [...summary.recentDays].sort((a, b) => a.date.getTime() - b.date.getTime());
	const legendY = chartArea.y + chartArea.height + 36;
	drawMemberFlowChart(ctx, chartArea, data, { y: legendY });

	const chartLabelY = chartArea.y - 15;
	const rightLabelX = chartArea.x + chartArea.width - 220;
	drawSectionLabel(ctx, chartArea.x + 12, chartLabelY, '#6366f1', 'Members');
	drawSectionLabel(ctx, rightLabelX, chartLabelY, '#22c55e', 'Joins & Leaves');

	const footerY = height - 44;
	const timestamp = new Date();
	ctx.fillStyle = '#94a3b8';
	ctx.font = '500 16px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
	ctx.textAlign = 'left';
	ctx.fillText(`Generated: ${formatPreciseTimestamp(timestamp, summary.timezone)}`, 48, footerY);
	ctx.textAlign = 'right';
	ctx.fillText(`Current Members: ${formatLargeNumber(summary.totalMembers)}`, width - 48, footerY);
	ctx.textAlign = 'left';

	return canvas.toBuffer('image/png');
}

export async function renderMessageSummaryCard(snapshot: GuildMessageSnapshot): Promise<Buffer> {
	const width = 960;
	const height = 600;
	const canvas = createCanvas(width, height);
	const ctx = canvas.getContext('2d');

	drawNeutralBackground(ctx, width, height);

	let guildIcon: Awaited<ReturnType<typeof loadImage>> | null = null;
	if (snapshot.guildIconUrl) {
		try {
			guildIcon = await loadImage(snapshot.guildIconUrl);
		} catch {
			guildIcon = null;
		}
	}

	const iconSize = 86;
	const iconX = 48;
	const iconY = 44;
	if (guildIcon) {
		drawAvatar(ctx, guildIcon, iconX, iconY, iconSize);
	}

	const titleX = guildIcon ? iconX + iconSize + 24 : 48;
	const titleY = guildIcon ? iconY + 38 : 72;
	ctx.fillStyle = '#f8fafc';
	ctx.font = '700 46px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
	ctx.fillText('# Messages', titleX, titleY);

	const guildName = snapshot.guildName ?? 'Server';
	ctx.fillStyle = '#cbd5f5';
	ctx.font = '500 24px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
	ctx.fillText(guildName, titleX, titleY + 36);

	const headerBottom = Math.max(titleY + 40, guildIcon ? iconY + iconSize : titleY + 40);

	const topRowY = headerBottom + 28;
	const lookbackCardWidth = 280;
	const lookbackCardHeight = 200;
	const metricCardWidth = 250;
	const metricCardHeight = 200;
	const gap = 26;

	drawLookbackCard(ctx, 48, topRowY, lookbackCardWidth, lookbackCardHeight, snapshot);
	drawMetricBreakdownCard(ctx, 48 + lookbackCardWidth + gap, topRowY, metricCardWidth, metricCardHeight, {
		title: 'Messages',
		accent: '#38bdf8',
		rows: [
			{ label: '1d', display: `${formatLargeNumber(snapshot.messageTotals['1d'])} messages` },
			{ label: '7d', display: `${formatLargeNumber(snapshot.messageTotals['7d'])} messages` },
			{ label: '30d', display: `${formatLargeNumber(snapshot.messageTotals['30d'])} messages` }
		]
	});
	drawMetricBreakdownCard(ctx, 48 + lookbackCardWidth + gap + metricCardWidth + gap, topRowY, metricCardWidth, metricCardHeight, {
		title: 'Voice Activity',
		accent: '#a855f7',
		rows: [
			{ label: '1d', display: formatHours(snapshot.voiceTotals['1d']) },
			{ label: '7d', display: formatHours(snapshot.voiceTotals['7d']) },
			{ label: '30d', display: formatHours(snapshot.voiceTotals['30d']) }
		]
	});

	const bottomRowY = topRowY + lookbackCardHeight + 32;
	const listCardWidth = (width - 48 * 2 - gap) / 2;
	const memberLines = buildTopList(snapshot.topMembers.slice(0, 3), 'messages');
	const channelLines = buildTopChannelList(snapshot.topChannels.slice(0, 3));

	drawTopListCard(ctx, 48, bottomRowY, listCardWidth, 'Top Message Members', '#22c55e', memberLines);
	drawTopListCard(ctx, 48 + listCardWidth + gap, bottomRowY, listCardWidth, 'Top Message Channels', '#3b82f6', channelLines);

	const footerY = height - 42;
	ctx.fillStyle = '#cbd5f5';
	ctx.font = '600 16px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
	ctx.textAlign = 'left';
	ctx.fillText(`Server Lookback: Last ${snapshot.lookbackDays} day${snapshot.lookbackDays === 1 ? '' : 's'}`, 48, footerY);
	ctx.textAlign = 'right';
	ctx.fillText(`Generated: ${formatPreciseTimestamp(new Date(), snapshot.timezone)}`, width - 48, footerY);
	ctx.textAlign = 'left';

	return canvas.toBuffer('image/png');
}

export async function renderCommandUsageCard(summary: CommandUsageSummary): Promise<Buffer> {
	const width = 960;
	const height = 660;
	const canvas = createCanvas(width, height);
	const ctx = canvas.getContext('2d');

	drawNeutralBackground(ctx, width, height);

	let guildIcon: Awaited<ReturnType<typeof loadImage>> | null = null;
	if (summary.guildIconUrl) {
		try {
			guildIcon = await loadImage(summary.guildIconUrl);
		} catch {
			guildIcon = null;
		}
	}

	const iconSize = 86;
	const iconX = 48;
	const iconY = 44;
	if (guildIcon) {
		drawAvatar(ctx, guildIcon, iconX, iconY, iconSize);
	}

	const titleX = guildIcon ? iconX + iconSize + 24 : 48;
	const titleY = guildIcon ? iconY + 38 : 72;
	ctx.fillStyle = '#f8fafc';
	ctx.font = '700 44px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
	ctx.fillText('Command Usage', titleX, titleY);

	const guildName = summary.guildName ?? 'Server';
	ctx.fillStyle = '#cbd5f5';
	ctx.font = '500 24px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
	ctx.fillText(guildName, titleX, titleY + 34);

	const headerBottom = Math.max(titleY + 40, guildIcon ? iconY + iconSize : titleY + 40);

	const dailyPoints = [...summary.recentDays]
		.map((day) => ({ ...day, date: new Date(day.date) }))
		.sort((a, b) => a.date.getTime() - b.date.getTime());

	const windowSum = (days: number) => {
		if (dailyPoints.length === 0) return 0;
		const slice = dailyPoints.slice(-Math.min(days, dailyPoints.length));
		return slice.reduce((total, entry) => total + entry.commandCount, 0);
	};

	const statsPaddingX = 48;
	const statGap = 22;
	const statHeight = 82;
	const statWidth = (width - statsPaddingX * 2 - statGap * 3) / 4;
	const statsY = headerBottom + 28;

	drawStatBox(ctx, statsPaddingX + 0 * (statWidth + statGap), statsY, statWidth, statHeight, 'Total Commands', summary.totalCommands, '#a855f7');

	const lastWeekWindow = Math.min(7, summary.lookbackDays);
	const lastWeekLabel = lastWeekWindow === 7 ? 'Last 7 Days' : `Last ${lastWeekWindow} Days`;
	drawStatBox(ctx, statsPaddingX + 1 * (statWidth + statGap), statsY, statWidth, statHeight, lastWeekLabel, windowSum(lastWeekWindow), '#6366f1');

	drawStatBox(ctx, statsPaddingX + 2 * (statWidth + statGap), statsY, statWidth, statHeight, 'Last Day', windowSum(1), '#38bdf8');

	const topCommandUses = summary.topCommands[0]?.uses ?? 0;
	drawStatBox(ctx, statsPaddingX + 3 * (statWidth + statGap), statsY, statWidth, statHeight, 'Top Command Uses', topCommandUses, '#f97316');

	const chartTop = statsY + statHeight + 38;
	const chartArea: ChartArea = {
		x: 48,
		y: chartTop,
		width: width - 96,
		height: 220
	};

	drawSectionLabel(ctx, chartArea.x + 6, chartArea.y - 24, '#a855f7', 'Daily Commands');
	drawCommandTrendChart(ctx, chartArea, dailyPoints);

	const listTop = chartArea.y + chartArea.height + 40;
	const listWidth = (width - 48 * 2 - 24) / 2;
	const topCommands = buildTopCommandList(summary.topCommands);
	const topUsers = buildTopCommandUserList(summary.topUsers);

	drawTopListCard(ctx, 48, listTop, listWidth, 'Top Commands', '#a855f7', topCommands);
	drawTopListCard(ctx, 48 + listWidth + 24, listTop, listWidth, 'Top Command Users', '#38bdf8', topUsers);

	const footerY = height - 42;
	ctx.fillStyle = '#cbd5f5';
	ctx.font = '600 16px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
	ctx.textAlign = 'left';
	ctx.fillText(`Lookback Window: Last ${summary.lookbackDays} day${summary.lookbackDays === 1 ? '' : 's'}`, 48, footerY);
	ctx.textAlign = 'right';
	ctx.fillText(`Generated: ${formatPreciseTimestamp(new Date(), summary.timezone)}`, width - 48, footerY);
	ctx.textAlign = 'left';

	return canvas.toBuffer('image/png');
}

export async function renderVoiceActivityCard(summary: VoiceActivitySummary): Promise<Buffer> {
	const width = 940;
	const height = 760;
	const canvas = createCanvas(width, height);
	const ctx = canvas.getContext('2d');

	drawBackground(ctx, width, height);

	let guildIcon: Awaited<ReturnType<typeof loadImage>> | null = null;
	if (summary.guildIconUrl) {
		try {
			guildIcon = await loadImage(summary.guildIconUrl);
		} catch {
			guildIcon = null;
		}
	}

	const iconSize = 88;
	const iconX = 44;
	const iconY = 42;
	if (guildIcon) {
		drawAvatar(ctx, guildIcon, iconX, iconY, iconSize);
	}

	const titleX = guildIcon ? iconX + iconSize + 24 : 48;
	const titleY = guildIcon ? iconY + 42 : 72;
	drawTitle(ctx, titleX, titleY, `${summary.guildName ?? 'Server'} Voice`);
	drawSubtitle(ctx, titleX, titleY + 32, `Last ${summary.lookbackDays} day${summary.lookbackDays === 1 ? '' : 's'}`);

	const statsY = Math.max(titleY + 72, guildIcon ? iconY + iconSize + 12 : titleY + 72);
	const statWidth = 230;
	const statHeight = 92;
	const statGap = 28;
	const statX = 48;

	const averageMinutes = summary.lookbackDays > 0 ? summary.totalVoiceMinutes / summary.lookbackDays : summary.totalVoiceMinutes;
	const peakDay = summary.recentDays.reduce<{ date: Date | null; value: number }>((acc, day) => {
		if (day.voiceMinutes > acc.value) return { date: day.date, value: day.voiceMinutes };
		return acc;
	}, { date: null, value: 0 });

	drawSummaryTile(ctx, statX, statsY, statWidth, statHeight, 'Total Voice', formatMinutesCompact(summary.totalVoiceMinutes), '#22d3ee');
	drawSummaryTile(ctx, statX + statWidth + statGap, statsY, statWidth, statHeight, 'Avg per Day', formatMinutesCompact(averageMinutes), '#38bdf8');
	const peakValue = peakDay.date ? `${formatMinutesCompact(peakDay.value)} · ${formatDate(peakDay.date)}` : '0m';
	drawSummaryTile(ctx, statX + (statWidth + statGap) * 2, statsY, statWidth, statHeight, 'Peak Activity', peakValue, '#a855f7');

	const chartArea: ChartArea = {
		x: 48,
		y: statsY + statHeight + 40,
		width: width - 96,
		height: 180
	};
	drawVoiceTrendChart(ctx, chartArea, summary.recentDays);

	const bottomRowY = chartArea.y + chartArea.height + 56;
	const listCardWidth = (width - 48 * 2 - 48) / 2;
	const memberLines = buildTopVoiceMemberList(summary.topMembers.slice(0, 3));
	const channelLines = buildTopVoiceChannelList(summary.topChannels.slice(0, 3));

	drawTopListCard(ctx, 48, bottomRowY, listCardWidth, 'Top Voice Members', '#22c55e', memberLines);
	drawTopListCard(ctx, 48 + listCardWidth + 40, bottomRowY, listCardWidth, 'Top Voice Channels', '#f97316', channelLines);

	const footerY = height - 44;
	ctx.save();
	ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
	ctx.lineWidth = 1;
	ctx.beginPath();
	ctx.moveTo(48, footerY - 18);
	ctx.lineTo(width - 48, footerY - 18);
	ctx.stroke();
	ctx.restore();
	ctx.fillStyle = '#cbd5f5';
	ctx.font = '500 16px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
	ctx.textAlign = 'left';
	ctx.fillText(`Generated: ${formatPreciseTimestamp(new Date(), summary.timezone)}`, 48, footerY);
	ctx.textAlign = 'right';
	ctx.fillText(`Lookback: ${summary.lookbackDays} day${summary.lookbackDays === 1 ? '' : 's'}`, width - 48, footerY);
	ctx.textAlign = 'left';

	return canvas.toBuffer('image/png');
}

export type TopScope = 'members' | 'channels' | 'both';
type TopListLine = { primary: string; secondary?: string; trailing?: string };

export async function renderTopStatsCard(overview: GuildOverviewSummary, scope: TopScope, limit: number, days: number): Promise<Buffer> {
	const width = 900;
	const height = 600;
	const canvas = createCanvas(width, height);
	const ctx = canvas.getContext('2d');

	drawBackground(ctx, width, height);

	let guildIcon: Awaited<ReturnType<typeof loadImage>> | null = null;
	if (overview.guildIconUrl) {
		try {
			guildIcon = await loadImage(overview.guildIconUrl);
		} catch {
			guildIcon = null;
		}
	}

	const iconSize = 88;
	const iconX = 40;
	const iconY = 36;
	if (guildIcon) {
		drawAvatar(ctx, guildIcon, iconX, iconY, iconSize);
	}

	const titleX = guildIcon ? iconX + iconSize + 24 : 40;
	const titleY = guildIcon ? iconY + 42 : 68;
	drawTitle(ctx, titleX, titleY, `${overview.guildName ?? 'Server'} top activity`);

	const descriptor = scope === 'both'
		? `members & channels`
		: scope === 'members'
			? 'members'
			: 'channels';
	const subtitle = `Top ${limit} ${descriptor} from the last ${days} day${days === 1 ? '' : 's'}`;
	drawSubtitle(ctx, titleX, titleY + 32, subtitle);

	const sections: Array<{ title: string; accent: string; lines: TopListLine[] }> = [];

	if (scope === 'members' || scope === 'both') {
		const lines = overview.topMembers.slice(0, limit).map((member, index) => {
			const label = member.displayName ?? member.username ?? member.userId;
			const metrics = [`${member.messages} msgs`, `${member.commands} cmds`];
			if (member.voiceMinutes > 0) metrics.push(`${member.voiceMinutes} min voice`);
			return {
				primary: `${index + 1}. ${label}`,
				secondary: metrics.join(' • ')
			};
		});
		sections.push({
			title: 'Top Members',
			accent: '#38bdf8',
			lines: lines.length ? lines : [{ primary: 'No member activity recorded yet.' }]
		});
	}

	if (scope === 'channels' || scope === 'both') {
		const lines = overview.topChannels.slice(0, limit).map((channel, index) => {
			const label = channel.name ? `#${channel.name}` : channel.channelId;
			const metrics = [`${channel.messages} msgs`, `${channel.commands} cmds`];
			return {
				primary: `${index + 1}. ${label}`,
				secondary: metrics.join(' • ')
			};
		});
		sections.push({
			title: 'Top Channels',
			accent: '#a855f7',
			lines: lines.length ? lines : [{ primary: 'No channel activity recorded yet.' }]
		});
	}

	const columns = sections.length === 1 ? 1 : 2;
	const baseX = 40;
	const gapX = 24;
	const cardWidth = columns === 1 ? width - baseX * 2 : (width - baseX * 2 - gapX) / 2;
	let rowY = Math.max(titleY + 88, guildIcon ? iconY + iconSize + 36 : titleY + 88);
	let colIndex = 0;
	let rowHeight = 0;

	sections.forEach((section, index) => {
		const x = columns === 1 ? baseX : baseX + colIndex * (cardWidth + gapX);
		const cardHeight = drawTopListCard(ctx, x, rowY, cardWidth, section.title, section.accent, section.lines);
		rowHeight = Math.max(rowHeight, cardHeight);
		colIndex++;
		const atRowEnd = colIndex === columns || index === sections.length - 1;
		if (atRowEnd) {
			rowY += rowHeight + 28;
			colIndex = 0;
			rowHeight = 0;
		}
	});

	const footerY = height - 48;
	ctx.fillStyle = '#94a3b8';
	ctx.font = '500 14px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
	ctx.fillText('Generated by server analytics', baseX, footerY);

	return canvas.toBuffer('image/png');
}

function drawBackground(ctx: SKRSContext2D, width: number, height: number) {
	const base = ctx.createLinearGradient(0, 0, width, height);
	base.addColorStop(0, '#050c1c');
	base.addColorStop(1, '#0e162d');
	ctx.fillStyle = base;
	ctx.fillRect(0, 0, width, height);

	const glow = ctx.createRadialGradient(width * 0.72, height * 0.18, 40, width * 0.72, height * 0.18, width * 0.9);
	glow.addColorStop(0, 'rgba(56, 189, 248, 0.25)');
	glow.addColorStop(1, 'rgba(15, 23, 42, 0)');
	ctx.fillStyle = glow;
	ctx.fillRect(0, 0, width, height);

	ctx.fillStyle = 'rgba(59, 130, 246, 0.12)';
	ctx.beginPath();
	ctx.ellipse(width * 0.15, height * 0.7, width * 0.35, height * 0.4, 0.3, 0, Math.PI * 2);
	ctx.fill();

	ctx.fillStyle = 'rgba(168, 85, 247, 0.08)';
	ctx.beginPath();
	ctx.ellipse(width * 0.85, height * 0.55, width * 0.32, height * 0.36, -0.4, 0, Math.PI * 2);
	ctx.fill();
}

function drawTitle(ctx: SKRSContext2D, x: number, y: number, text: string) {
	ctx.fillStyle = '#f8fafc';
	ctx.font = '700 42px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
	ctx.textBaseline = 'alphabetic';
	ctx.fillText(text, x, y);

	const measure = ctx.measureText(text);
	const accentWidth = Math.min(measure.width, 220);
	ctx.fillStyle = '#38bdf8';
	ctx.fillRect(x, y + 10, accentWidth, 4);
}

function drawSubtitle(ctx: SKRSContext2D, x: number, y: number, text: string) {
	ctx.fillStyle = '#cbd5f5';
	ctx.font = '400 20px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
	ctx.fillText(text, x, y);
}

function drawStatBox(ctx: SKRSContext2D, x: number, y: number, width: number, height: number, label: string, value: number, accent: string) {
	ctx.save();
	ctx.shadowColor = 'rgba(2, 6, 23, 0.5)';
	ctx.shadowBlur = 28;
	ctx.shadowOffsetY = 12;
	const cardGradient = ctx.createLinearGradient(x, y, x, y + height);
	cardGradient.addColorStop(0, 'rgba(15, 23, 42, 0.95)');
	cardGradient.addColorStop(1, 'rgba(15, 23, 42, 0.78)');
	roundedRect(ctx, x, y, width, height, 18, cardGradient);
	ctx.restore();

	ctx.fillStyle = accent;
	ctx.fillRect(x + 18, y + 16, width - 36, 3);

	ctx.fillStyle = '#94a3b8';
	ctx.font = '600 11px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
	ctx.textBaseline = 'top';
	ctx.fillText(label.toUpperCase(), x + 22, y + 26);

	ctx.fillStyle = '#f8fafc';
	ctx.font = '700 20px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
	ctx.textBaseline = 'top';
	ctx.fillText(formatLargeNumber(value), x + 22, y + 26 + 20);
}

function drawSectionLabel(ctx: SKRSContext2D, x: number, y: number, color: string, text: string) {
	ctx.save();
	ctx.fillStyle = color;
	ctx.beginPath();
	ctx.arc(x + 6, y, 6, 0, Math.PI * 2);
	ctx.fill();
	ctx.fillStyle = '#e2e8f0';
	ctx.font = '600 16px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
	ctx.textBaseline = 'middle';
	ctx.textAlign = 'left';
	ctx.fillText(text, x + 18, y);
	ctx.restore();
}

function drawSummaryTile(ctx: SKRSContext2D, x: number, y: number, width: number, height: number, title: string, value: string, accent: string) {
	ctx.save();
	ctx.shadowColor = 'rgba(2, 6, 23, 0.45)';
	ctx.shadowBlur = 22;
	ctx.shadowOffsetY = 12;
	const gradient = ctx.createLinearGradient(x, y, x, y + height);
	gradient.addColorStop(0, 'rgba(15, 23, 42, 0.9)');
	gradient.addColorStop(1, 'rgba(15, 23, 42, 0.7)');
	roundedRect(ctx, x, y, width, height, 20, gradient);
	ctx.restore();

	ctx.fillStyle = accent;
	ctx.fillRect(x + 24, y + 18, width - 48, 3);

	const contentTop = y + 38;
	ctx.fillStyle = '#cbd5f5';
	ctx.font = '600 15px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
	ctx.fillText(title, x + 28, contentTop);

	ctx.fillStyle = '#f8fafc';
	ctx.font = '700 24px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
	ctx.fillText(value, x + 28, contentTop + 40);
}

function drawNeutralBackground(ctx: SKRSContext2D, width: number, height: number) {
	const gradient = ctx.createLinearGradient(0, 0, width, height);
	gradient.addColorStop(0, '#0f172a');
	gradient.addColorStop(1, '#1e293b');
	ctx.fillStyle = gradient;
	ctx.fillRect(0, 0, width, height);

	const overlay = ctx.createRadialGradient(width * 0.8, height * 0.2, 30, width * 0.8, height * 0.2, width * 0.6);
	overlay.addColorStop(0, 'rgba(59, 130, 246, 0.18)');
	overlay.addColorStop(1, 'rgba(15, 23, 42, 0)');
	ctx.fillStyle = overlay;
	ctx.fillRect(0, 0, width, height);
}

function drawCommandTrendChart(ctx: SKRSContext2D, area: ChartArea, data: Array<{ date: Date; commandCount: number }>) {
	ctx.save();
	ctx.shadowColor = 'rgba(15, 23, 42, 0.55)';
	ctx.shadowBlur = 26;
	ctx.shadowOffsetY = 16;
	const panelGradient = ctx.createLinearGradient(area.x, area.y - 28, area.x, area.y + area.height + 60);
	panelGradient.addColorStop(0, 'rgba(15, 23, 42, 0.96)');
	panelGradient.addColorStop(1, 'rgba(15, 23, 42, 0.8)');
	roundedRect(ctx, area.x - 20, area.y - 28, area.width + 40, area.height + 70, 22, panelGradient);
	ctx.restore();

	const background = ctx.createLinearGradient(area.x, area.y, area.x, area.y + area.height);
	background.addColorStop(0, 'rgba(30, 41, 59, 0.92)');
	background.addColorStop(1, 'rgba(17, 24, 39, 0.94)');
	ctx.fillStyle = background;
	ctx.fillRect(area.x, area.y, area.width, area.height);

	ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
	ctx.lineWidth = 1.1;
	ctx.strokeRect(area.x, area.y, area.width, area.height);

	if (data.length === 0) {
		ctx.fillStyle = '#cbd5f5';
		ctx.font = '500 18px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
		ctx.textAlign = 'center';
		ctx.fillText('No command usage recorded yet', area.x + area.width / 2, area.y + area.height / 2);
		ctx.textAlign = 'left';
		return;
	}

	const maxValue = Math.max(...data.map((entry) => entry.commandCount), 1);
	const axis = computeAxis(maxValue);
	drawHorizontalGrid(ctx, area, axis);

	const baseline = area.y + area.height;
	const step = data.length > 1 ? area.width / (data.length - 1) : 0;
	const points = data.map((entry, index) => {
		const x = area.x + (data.length === 1 ? area.width / 2 : step * index);
		const y = baseline - scaleValue(entry.commandCount, axis, area.height);
		return { x, y };
	});

	const gradient = ctx.createLinearGradient(0, area.y, 0, baseline);
	gradient.addColorStop(0, 'rgba(168, 85, 247, 0.28)');
	gradient.addColorStop(1, 'rgba(168, 85, 247, 0)');

	ctx.beginPath();
	ctx.moveTo(points[0].x, baseline);
	points.forEach((point) => {
		ctx.lineTo(point.x, point.y);
	});
	ctx.lineTo(points[points.length - 1].x, baseline);
	ctx.closePath();
	ctx.fillStyle = gradient;
	ctx.fill();

	ctx.strokeStyle = '#a855f7';
	ctx.lineWidth = 3;
	ctx.beginPath();
	points.forEach((point, index) => {
		if (index === 0) ctx.moveTo(point.x, point.y);
		else ctx.lineTo(point.x, point.y);
	});
	ctx.stroke();

	ctx.fillStyle = '#cbd5f5';
	points.forEach((point) => {
		ctx.beginPath();
		ctx.arc(point.x, point.y, 4, 0, Math.PI * 2);
		ctx.fill();
	});

	ctx.font = '500 12px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
	ctx.textAlign = 'center';
	ctx.fillStyle = '#e2e8f0';
	data.forEach((entry, index) => {
		const x = points[index].x;
		ctx.fillText(formatDate(entry.date), x, baseline + 18);
	});
	ctx.textAlign = 'left';
}

function drawVoiceTrendChart(ctx: SKRSContext2D, area: ChartArea, data: Array<{ date: Date; voiceMinutes: number }>) {
	ctx.save();
	ctx.shadowColor = 'rgba(2, 6, 23, 0.55)';
	ctx.shadowBlur = 28;
	ctx.shadowOffsetY = 18;
	const panelGradient = ctx.createLinearGradient(area.x, area.y - 24, area.x, area.y + area.height + 60);
	panelGradient.addColorStop(0, 'rgba(15, 23, 42, 0.96)');
	panelGradient.addColorStop(1, 'rgba(15, 23, 42, 0.82)');
	roundedRect(ctx, area.x - 20, area.y - 28, area.width + 40, area.height + 72, 24, panelGradient);
	ctx.restore();

	const bg = ctx.createLinearGradient(area.x, area.y, area.x, area.y + area.height);
	bg.addColorStop(0, 'rgba(8, 14, 30, 0.85)');
	bg.addColorStop(1, 'rgba(8, 12, 22, 0.92)');
	ctx.fillStyle = bg;
	ctx.fillRect(area.x, area.y, area.width, area.height);

	ctx.strokeStyle = 'rgba(59, 130, 246, 0.18)';
	ctx.lineWidth = 1.2;
	ctx.strokeRect(area.x, area.y, area.width, area.height);

	if (data.length === 0) {
		ctx.fillStyle = '#94a3b8';
		ctx.font = '500 18px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
		ctx.textAlign = 'center';
		ctx.fillText('No voice activity yet', area.x + area.width / 2, area.y + area.height / 2);
		ctx.textAlign = 'left';
		return;
	}

	const maxValue = Math.max(...data.map((day) => day.voiceMinutes), 1);
	const axis = computeAxis(maxValue);
	drawHorizontalGrid(ctx, area, axis);

	const step = data.length > 1 ? area.width / (data.length - 1) : 0;
	const baseline = area.y + area.height;
	const points = data.map((day, index) => {
		const x = area.x + (data.length === 1 ? area.width / 2 : step * index);
		const value = scaleValue(day.voiceMinutes, axis, area.height);
		return { x, y: baseline - value };
	});

	const gradient = ctx.createLinearGradient(0, area.y, 0, baseline);
	gradient.addColorStop(0, 'rgba(34, 197, 94, 0.28)');
	gradient.addColorStop(1, 'rgba(34, 197, 94, 0)');

	ctx.beginPath();
	ctx.moveTo(points[0].x, baseline);
	points.forEach((point) => {
		ctx.lineTo(point.x, point.y);
	});
	ctx.lineTo(points[points.length - 1].x, baseline);
	ctx.closePath();
	ctx.fillStyle = gradient;
	ctx.fill();

	ctx.strokeStyle = '#22c55e';
	ctx.lineWidth = 3;
	ctx.beginPath();
	points.forEach((point, index) => {
		if (index === 0) ctx.moveTo(point.x, point.y);
		else ctx.lineTo(point.x, point.y);
	});
	ctx.stroke();

	ctx.fillStyle = '#22c55e';
	points.forEach((point) => {
		ctx.beginPath();
		ctx.arc(point.x, point.y, 4, 0, Math.PI * 2);
		ctx.fill();
	});

	ctx.fillStyle = '#cbd5f5';
	ctx.font = '500 12px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
	ctx.textAlign = 'center';
	data.forEach((day, index) => {
		const x = points[index].x;
		ctx.fillText(formatDate(day.date), x, baseline + 18);
	});
	ctx.textAlign = 'left';
}

type BreakdownRow = { label: string; display: string };
type MetricBreakdownOptions = {
	title: string;
	accent: string;
	rows: BreakdownRow[];
};

function drawLookbackCard(ctx: SKRSContext2D, x: number, y: number, width: number, height: number, snapshot: GuildMessageSnapshot) {
	ctx.save();
	ctx.shadowColor = 'rgba(2, 6, 23, 0.55)';
	ctx.shadowBlur = 28;
	ctx.shadowOffsetY = 16;
	const bg = ctx.createLinearGradient(x, y, x, y + height);
	bg.addColorStop(0, 'rgba(15, 23, 42, 0.95)');
	bg.addColorStop(1, 'rgba(15, 23, 42, 0.75)');
	roundedRect(ctx, x, y, width, height, 24, bg);
	ctx.restore();

	ctx.fillStyle = '#cbd5f5';
	ctx.font = '600 18px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
	ctx.fillText('Server Lookback', x + 26, y + 32);

	ctx.fillStyle = '#64748b';
	ctx.font = '500 16px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
	ctx.fillText(`Last ${snapshot.lookbackDays} day${snapshot.lookbackDays === 1 ? '' : 's'}`, x + 26, y + 60);

	ctx.fillStyle = '#f8fafc';
	ctx.font = '700 56px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
	ctx.fillText(formatLargeNumber(snapshot.totalMessages), x + 26, y + height / 2 + 18);

	ctx.fillStyle = '#94a3b8';
	ctx.font = '500 22px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
	ctx.fillText('messages', x + 26, y + height / 2 + 56);
}

function drawMetricBreakdownCard(ctx: SKRSContext2D, x: number, y: number, width: number, height: number, options: MetricBreakdownOptions) {
	ctx.save();
	ctx.shadowColor = 'rgba(2, 6, 23, 0.48)';
	ctx.shadowBlur = 24;
	ctx.shadowOffsetY = 14;
	const bg = ctx.createLinearGradient(x, y, x, y + height);
	bg.addColorStop(0, 'rgba(15, 23, 42, 0.92)');
	bg.addColorStop(1, 'rgba(15, 23, 42, 0.74)');
	roundedRect(ctx, x, y, width, height, 22, bg);
	ctx.restore();

	ctx.fillStyle = options.accent;
	ctx.fillRect(x + 24, y + 24, width - 48, 3);

	ctx.fillStyle = '#f8fafc';
	ctx.font = '600 20px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
	ctx.fillText(options.title, x + 24, y + 58);

	const rowHeight = 44;
	let rowY = y + 104;
	options.rows.forEach((row) => {
		ctx.fillStyle = '#94a3b8';
		ctx.font = '600 18px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
		ctx.fillText(row.label.toUpperCase(), x + 28, rowY);

		ctx.fillStyle = '#e2e8f0';
		ctx.font = '600 20px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
		ctx.textAlign = 'right';
		ctx.fillText(row.display, x + width - 28, rowY);
		ctx.textAlign = 'left';
		rowY += rowHeight;
	});
}

function buildTopCommandList(entries: Array<{ commandName: string; uses: number; lastUsedAt: Date | null }>): TopListLine[] {
	if (entries.length === 0) {
		return [{ primary: 'No commands used yet.' }];
	}

	return entries.map((entry, index) => {
		const label = formatCommandName(entry.commandName);
		const secondary = entry.lastUsedAt ? `Last used ${formatDate(entry.lastUsedAt)}` : undefined;
		return {
			primary: `${index + 1}. ${label}`,
			secondary,
			trailing: formatLargeNumber(entry.uses)
		};
	});
}

function buildTopCommandUserList(entries: Array<{ userId: string; username?: string; displayName?: string | null; commandCount: number }>): TopListLine[] {
	if (entries.length === 0) {
		return [{ primary: 'No command usage recorded yet.' }];
	}

	return entries.map((entry, index) => {
		const name = entry.displayName ?? entry.username ?? entry.userId;
		const handle = entry.username ? `@${entry.username}` : undefined;
		return {
			primary: `${index + 1}. ${name}`,
			secondary: handle && handle !== name ? handle : undefined,
			trailing: formatLargeNumber(entry.commandCount)
		};
	});
}

function formatCommandName(name: string): string {
	return name.startsWith('/') ? name : `/${name}`;
}

function buildTopList(entries: Array<{ username?: string; displayName?: string | null; userId: string; messages: number }>, unit: string): TopListLine[] {
	if (entries.length === 0) {
		return [{ primary: 'No member activity yet.' }];
	}

	return entries.map((entry, index) => {
		const label = entry.displayName ?? entry.username ?? entry.userId;
		return {
			primary: `${index + 1}. ${label}`,
			secondary: `${formatLargeNumber(entry.messages)} ${unit}`
		};
	});
}

function buildTopChannelList(entries: Array<{ channelId: string; name?: string | null; messages: number }>): TopListLine[] {
	if (entries.length === 0) {
		return [{ primary: 'No channel activity yet.' }];
	}

	return entries.map((entry, index) => {
		const label = entry.name ? `#${entry.name}` : entry.channelId;
		return {
			primary: `${index + 1}. ${label}`,
			secondary: `${formatLargeNumber(entry.messages)} messages`
		};
	});
}

function buildTopVoiceMemberList(entries: Array<{ userId: string; username?: string; displayName?: string | null; voiceMinutes: number }>): TopListLine[] {
	if (entries.length === 0) {
		return [{ primary: 'No members recorded in voice yet.' }];
	}

	return entries.map((entry, index) => {
		const label = entry.displayName ?? entry.username ?? entry.userId;
		return {
			primary: `${index + 1}. ${label}`,
			trailing: formatMinutesCompact(entry.voiceMinutes)
		};
	});
}

function buildTopVoiceChannelList(entries: Array<{ channelId: string; name?: string | null; voiceMinutes: number }>): TopListLine[] {
	if (entries.length === 0) {
		return [{ primary: 'No voice channel activity yet.' }];
	}

	return entries.map((entry, index) => {
		const label = entry.name ? `#${entry.name}` : entry.channelId;
		return {
			primary: `${index + 1}. ${label}`,
			trailing: formatMinutesCompact(entry.voiceMinutes)
		};
	});
}

function calculateMetaPillWidth(ctx: SKRSContext2D, label: string, valueText: string): number {
	const paddingX = 20;
	const labelText = label.toUpperCase();

	const previousFont = ctx.font;
	ctx.font = '600 18px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
	const valueWidth = ctx.measureText(valueText).width;
	ctx.font = '500 11px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
	const labelWidth = ctx.measureText(labelText).width;
	ctx.font = previousFont;

	const contentWidth = Math.max(valueWidth, labelWidth);
	return Math.max(210, contentWidth + paddingX * 2);
}

function drawMeta(ctx: SKRSContext2D, x: number, y: number, label: string, value: Date, accent: string) {
	const labelText = label.toUpperCase();
	const valueText = formatTimestamp(value);
	const paddingX = 20;
	const paddingY = 14;
	const pillHeight = 52;

	ctx.font = '600 18px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
	const valueWidth = ctx.measureText(valueText).width;
	ctx.font = '500 11px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
	const labelWidth = ctx.measureText(labelText).width;
	const contentWidth = Math.max(valueWidth, labelWidth);
	const pillWidth = Math.max(210, contentWidth + paddingX * 2);

	ctx.save();
	ctx.shadowColor = 'rgba(2, 6, 23, 0.45)';
	ctx.shadowBlur = 20;
	ctx.shadowOffsetY = 10;
	const gradient = ctx.createLinearGradient(x, y, x, y + pillHeight);
	gradient.addColorStop(0, 'rgba(13, 22, 42, 0.95)');
	gradient.addColorStop(1, 'rgba(13, 20, 36, 0.82)');
	roundedRect(ctx, x, y, pillWidth, pillHeight, 18, gradient);
	ctx.restore();

	ctx.fillStyle = accent;
	ctx.fillRect(x + 18, y + pillHeight - 8, 32, 3);

	ctx.fillStyle = '#94a3b8';
	ctx.font = '500 11px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
	ctx.textBaseline = 'top';
	ctx.fillText(labelText, x + paddingX, y + paddingY);

	ctx.fillStyle = '#f8fafc';
	ctx.font = '600 18px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
	ctx.textBaseline = 'alphabetic';
	ctx.fillText(valueText, x + paddingX, y + pillHeight - paddingY + 4);
}

function measureTopListHeight(lines: TopListLine[]): number {
	const topPadding = 78;
	const bottomPadding = 32;
	let contentHeight = 0;
	for (const line of lines) {
		contentHeight += line.secondary ? 44 : 30;
	}
	return topPadding + contentHeight + bottomPadding;
}

function drawTopListCard(ctx: SKRSContext2D, x: number, y: number, width: number, title: string, accent: string, lines: TopListLine[]): number {
	const cardHeight = measureTopListHeight(lines);
	ctx.save();
	ctx.shadowColor = 'rgba(2, 6, 23, 0.48)';
	ctx.shadowBlur = 26;
	ctx.shadowOffsetY = 18;
	const cardGradient = ctx.createLinearGradient(x, y, x, y + cardHeight);
	cardGradient.addColorStop(0, 'rgba(15, 23, 42, 0.94)');
	cardGradient.addColorStop(1, 'rgba(12, 20, 36, 0.84)');
	roundedRect(ctx, x, y, width, cardHeight, 20, cardGradient);
	ctx.restore();

	ctx.fillStyle = accent;
	ctx.fillRect(x + 22, y + 20, width - 44, 3);

	ctx.fillStyle = '#f8fafc';
	ctx.font = '700 22px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
	ctx.fillText(title, x + 24, y + 48);

	let lineY = y + 78;
	for (const line of lines) {
		ctx.fillStyle = '#f8fafc';
		ctx.font = '600 18px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
		ctx.fillText(line.primary, x + 24, lineY);
		if (line.trailing) {
			ctx.fillStyle = '#cbd5f5';
			ctx.font = '600 16px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
			ctx.textAlign = 'right';
			ctx.fillText(line.trailing, x + width - 28, lineY);
			ctx.textAlign = 'left';
		}
		if (line.secondary) {
			ctx.fillStyle = '#94a3b8';
			ctx.font = '500 13px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
			ctx.fillText(line.secondary, x + 24, lineY + 20);
			lineY += 44;
		} else {
			lineY += 30;
		}
	}

	return cardHeight;
}

type LegendOptions = {
	anchor?: 'below' | 'above';
	offset?: number;
	y?: number;
};

function drawMemberChart(ctx: SKRSContext2D, area: ChartArea, data: MemberChartPoint[]) {
	ctx.save();
	ctx.shadowColor = 'rgba(2, 6, 23, 0.58)';
	ctx.shadowBlur = 26;
	ctx.shadowOffsetY = 18;
	const panelGradient = ctx.createLinearGradient(area.x, area.y - 22, area.x, area.y + area.height + 60);
	panelGradient.addColorStop(0, 'rgba(16, 26, 48, 0.96)');
	panelGradient.addColorStop(1, 'rgba(12, 20, 36, 0.88)');
	roundedRect(ctx, area.x - 20, area.y - 28, area.width + 40, area.height + 72, 22, panelGradient);
	ctx.restore();

	const chartBg = ctx.createLinearGradient(area.x, area.y, area.x, area.y + area.height);
	chartBg.addColorStop(0, 'rgba(8, 14, 30, 0.85)');
	chartBg.addColorStop(1, 'rgba(8, 12, 22, 0.9)');
	ctx.fillStyle = chartBg;
	ctx.fillRect(area.x, area.y, area.width, area.height);
	ctx.strokeStyle = 'rgba(59, 130, 246, 0.12)';
	ctx.lineWidth = 1.2;
	ctx.strokeRect(area.x, area.y, area.width, area.height);

	drawLegendRow(ctx, area, [
		{ color: '#3b82f6', label: 'Messages' },
		{ color: '#a855f7', label: 'Commands' },
		{ color: '#22d3ee', label: 'Voice (min)' }
	]);

	if (data.length === 0) {
		ctx.fillStyle = '#94a3b8';
		ctx.font = '400 18px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
		ctx.textAlign = 'center';
		ctx.fillText('No daily activity yet', area.x + area.width / 2, area.y + area.height / 2);
		ctx.textAlign = 'left';
		return;
	}

	const axis = computeAxis(Math.max(...data.map((day) => Math.max(day.messageCount, day.commandCount, day.voiceMinutes)), 1));
	drawHorizontalGrid(ctx, area, axis);

	const slotWidth = area.width / data.length;
	const barWidth = Math.min(38, slotWidth * 0.32);
	const voicePoints: Array<{ x: number; y: number }> = [];

	data.forEach((day, index) => {
		const baseX = area.x + slotWidth * index;
		const centerX = baseX + slotWidth / 2;
		const baseY = area.y + area.height;

		const messageHeight = scaleValue(day.messageCount, axis, area.height);
		const messageGradient = ctx.createLinearGradient(centerX - barWidth, area.y, centerX - barWidth, baseY);
		messageGradient.addColorStop(0, 'rgba(59, 130, 246, 0.9)');
		messageGradient.addColorStop(1, 'rgba(37, 99, 235, 0.55)');
		ctx.fillStyle = messageGradient;
		ctx.fillRect(centerX - barWidth - 3, baseY - messageHeight, barWidth, messageHeight);

		const commandHeight = scaleValue(day.commandCount, axis, area.height);
		const commandGradient = ctx.createLinearGradient(centerX, area.y, centerX, baseY);
		commandGradient.addColorStop(0, 'rgba(168, 85, 247, 0.9)');
		commandGradient.addColorStop(1, 'rgba(126, 34, 206, 0.55)');
		ctx.fillStyle = commandGradient;
		ctx.fillRect(centerX + 3, baseY - commandHeight, barWidth, commandHeight);

		const voiceHeight = scaleValue(day.voiceMinutes, axis, area.height);
		voicePoints.push({ x: centerX, y: baseY - voiceHeight });

		ctx.fillStyle = '#cbd5f5';
		ctx.font = '500 12px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
		ctx.textAlign = 'center';
		ctx.fillText(formatDate(day.date), centerX, baseY + 18);
	});

	ctx.textAlign = 'left';
	drawLine(ctx, voicePoints, '#22d3ee', area, 0.22);
}

function drawAvatar(ctx: SKRSContext2D, image: Awaited<ReturnType<typeof loadImage>>, x: number, y: number, size: number) {
	const radius = size / 2;
	ctx.save();
	ctx.beginPath();
	ctx.arc(x + radius, y + radius, radius, 0, Math.PI * 2);
	ctx.closePath();
	ctx.clip();
	ctx.drawImage(image, x, y, size, size);
	ctx.restore();

	ctx.save();
	ctx.lineWidth = 4;
	ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
	ctx.beginPath();
	ctx.arc(x + radius, y + radius, radius - 2, 0, Math.PI * 2);
	ctx.stroke();
	ctx.restore();
}

type LegendItem = { color: string; label: string };

function drawLegendRow(ctx: SKRSContext2D, area: ChartArea, items: LegendItem[], options: LegendOptions = {}) {
	const paddingX = 18;
	const swatchRadius = 5;
	const between = 18;
	const swatchDiameter = swatchRadius * 2;

	ctx.font = '600 13px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
	const textWidths = items.map((item) => ctx.measureText(item.label).width);
	const itemWidths = textWidths.map((width) => swatchDiameter + 8 + width);
	const contentWidth = itemWidths.reduce((acc, width) => acc + width, 0) + between * (items.length - 1);
	const legendWidth = contentWidth + paddingX * 2;
	const legendHeight = 32;
	const legendX = area.x + (area.width - legendWidth) / 2;
	const anchor = options.anchor ?? 'below';
	const offset = options.offset ?? 18;
	const legendY = options.y ?? (anchor === 'below' ? area.y + area.height + offset : area.y - legendHeight - offset);

	ctx.save();
	ctx.shadowColor = 'rgba(2, 6, 23, 0.35)';
	ctx.shadowBlur = 14;
	ctx.shadowOffsetY = 8;
	const bg = ctx.createLinearGradient(legendX, legendY, legendX, legendY + legendHeight);
	bg.addColorStop(0, 'rgba(15, 23, 42, 0.92)');
	bg.addColorStop(1, 'rgba(15, 23, 42, 0.78)');
	roundedRect(ctx, legendX, legendY, legendWidth, legendHeight, 16, bg);
	ctx.restore();

	let cursor = legendX + paddingX;
	items.forEach((item, index) => {
		ctx.fillStyle = item.color;
		ctx.beginPath();
		ctx.arc(cursor + swatchRadius, legendY + legendHeight / 2, swatchRadius, 0, Math.PI * 2);
		ctx.fill();

		ctx.fillStyle = '#e2e8f0';
		ctx.font = '600 13px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
		ctx.textBaseline = 'middle';
		const textX = cursor + swatchDiameter + 8;
		ctx.fillText(item.label, textX, legendY + legendHeight / 2 + 1);

		cursor += itemWidths[index] + (index < items.length - 1 ? between : 0);
	});
}

function drawGuildChart(ctx: SKRSContext2D, area: ChartArea, data: GuildChartPoint[], legendOptions: LegendOptions = {}) {
	ctx.save();
	ctx.shadowColor = 'rgba(2, 6, 23, 0.6)';
	ctx.shadowBlur = 26;
	ctx.shadowOffsetY = 18;
	const panelGradient = ctx.createLinearGradient(area.x, area.y - 22, area.x, area.y + area.height + 72);
	panelGradient.addColorStop(0, 'rgba(16, 26, 48, 0.96)');
	panelGradient.addColorStop(1, 'rgba(12, 20, 36, 0.88)');
	roundedRect(ctx, area.x - 20, area.y - 32, area.width + 40, area.height + 82, 22, panelGradient);
	ctx.restore();

	const chartBg = ctx.createLinearGradient(area.x, area.y, area.x, area.y + area.height);
	chartBg.addColorStop(0, 'rgba(8, 14, 30, 0.85)');
	chartBg.addColorStop(1, 'rgba(8, 12, 22, 0.9)');
	ctx.fillStyle = chartBg;
	ctx.fillRect(area.x, area.y, area.width, area.height);
	ctx.strokeStyle = 'rgba(168, 85, 247, 0.12)';
	ctx.lineWidth = 1.2;
	ctx.strokeRect(area.x, area.y, area.width, area.height);

	drawLegendRow(ctx, area, [
		{ color: '#3b82f6', label: 'Messages' },
		{ color: '#a855f7', label: 'Commands' },
		{ color: '#22d3ee', label: 'Voice (min)' }
	], legendOptions);

	if (data.length === 0) {
		ctx.fillStyle = '#94a3b8';
		ctx.font = '400 18px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
		ctx.textAlign = 'center';
		ctx.fillText('No recent server activity yet', area.x + area.width / 2, area.y + area.height / 2);
		ctx.textAlign = 'left';
		return;
	}

	const axis = computeAxis(Math.max(...data.map((day) => Math.max(day.messageCount, day.commandCount, day.voiceMinutes)), 1));
	drawHorizontalGrid(ctx, area, axis);

	const slotWidth = area.width / data.length;
	const barWidth = Math.min(48, slotWidth * 0.32);
	const voicePoints: Array<{ x: number; y: number }> = [];

	data.forEach((day, index) => {
		const baseX = area.x + slotWidth * index;
		const centerX = baseX + slotWidth / 2;
		const baseY = area.y + area.height;

		const messageHeight = scaleValue(day.messageCount, axis, area.height);
		const messageGradient = ctx.createLinearGradient(centerX - barWidth, area.y, centerX - barWidth, baseY);
		messageGradient.addColorStop(0, 'rgba(59, 130, 246, 0.92)');
		messageGradient.addColorStop(1, 'rgba(37, 99, 235, 0.55)');
		ctx.fillStyle = messageGradient;
		ctx.fillRect(centerX - barWidth - 4, baseY - messageHeight, barWidth, messageHeight);

		const commandHeight = scaleValue(day.commandCount, axis, area.height);
		const commandGradient = ctx.createLinearGradient(centerX, area.y, centerX, baseY);
		commandGradient.addColorStop(0, 'rgba(168, 85, 247, 0.92)');
		commandGradient.addColorStop(1, 'rgba(126, 34, 206, 0.55)');
		ctx.fillStyle = commandGradient;
		ctx.fillRect(centerX + 4, baseY - commandHeight, barWidth, commandHeight);

		const voiceHeight = scaleValue(day.voiceMinutes, axis, area.height);
		voicePoints.push({ x: centerX, y: baseY - voiceHeight });

		ctx.fillStyle = '#cbd5f5';
		ctx.font = '500 12px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
		ctx.textAlign = 'center';
		ctx.fillText(formatDate(day.date), centerX, baseY + 20);
	});

	ctx.textAlign = 'left';
	drawLine(ctx, voicePoints, '#22d3ee', area, 0.2);
}

function drawMemberFlowChart(ctx: SKRSContext2D, area: ChartArea, data: Array<{ date: Date; newMembers: number; departedMembers: number }>, legendOptions: LegendOptions = {}) {
	ctx.save();
	ctx.shadowColor = 'rgba(2, 6, 23, 0.6)';
	ctx.shadowBlur = 26;
	ctx.shadowOffsetY = 18;
	const panelGradient = ctx.createLinearGradient(area.x, area.y - 22, area.x, area.y + area.height + 72);
	panelGradient.addColorStop(0, 'rgba(16, 26, 48, 0.96)');
	panelGradient.addColorStop(1, 'rgba(12, 20, 36, 0.88)');
	roundedRect(ctx, area.x - 20, area.y - 32, area.width + 40, area.height + 82, 22, panelGradient);
	ctx.restore();

	const chartBg = ctx.createLinearGradient(area.x, area.y, area.x, area.y + area.height);
	chartBg.addColorStop(0, 'rgba(8, 14, 30, 0.85)');
	chartBg.addColorStop(1, 'rgba(8, 12, 22, 0.9)');
	ctx.fillStyle = chartBg;
	ctx.fillRect(area.x, area.y, area.width, area.height);
	ctx.strokeStyle = 'rgba(59, 130, 246, 0.12)';
	ctx.lineWidth = 1.2;
	ctx.strokeRect(area.x, area.y, area.width, area.height);

	drawLegendRow(ctx, area, [
		{ color: '#22c55e', label: 'Members Joined' },
		{ color: '#ef4444', label: 'Members Left' }
	], legendOptions);

	if (data.length === 0) {
		ctx.fillStyle = '#94a3b8';
		ctx.font = '400 18px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
		ctx.textAlign = 'center';
		ctx.fillText('No member changes yet', area.x + area.width / 2, area.y + area.height / 2);
		ctx.textAlign = 'left';
		return;
	}

	const halfHeight = area.height / 2;
	const maxValue = Math.max(1, ...data.map((day) => Math.max(day.newMembers, day.departedMembers)));
	const axis = computeAxis(maxValue);
	drawBiDirectionalGrid(ctx, area, axis);

	const slotWidth = area.width / data.length;
	const barWidth = Math.min(42, slotWidth * 0.4);
	const baseline = area.y + halfHeight;

	data.forEach((day, index) => {
		const centerX = area.x + slotWidth * index + slotWidth / 2;
		const joinHeight = scaleValue(day.newMembers, axis, halfHeight);
		const leaveHeight = scaleValue(day.departedMembers, axis, halfHeight);

		const joinGradient = ctx.createLinearGradient(centerX, baseline - joinHeight, centerX, baseline);
		joinGradient.addColorStop(0, 'rgba(34, 197, 94, 0.92)');
		joinGradient.addColorStop(1, 'rgba(22, 163, 74, 0.55)');
		ctx.fillStyle = joinGradient;
		ctx.fillRect(centerX - barWidth / 2, baseline - joinHeight, barWidth, joinHeight);

		const leaveGradient = ctx.createLinearGradient(centerX, baseline, centerX, baseline + leaveHeight);
		leaveGradient.addColorStop(0, 'rgba(239, 68, 68, 0.92)');
		leaveGradient.addColorStop(1, 'rgba(220, 38, 38, 0.55)');
		ctx.fillStyle = leaveGradient;
		ctx.fillRect(centerX - barWidth / 2, baseline, barWidth, leaveHeight);

		ctx.fillStyle = '#cbd5f5';
		ctx.font = '500 12px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
		ctx.textAlign = 'center';
		ctx.fillText(formatDate(day.date), centerX, area.y + area.height + 22);
	});

	ctx.textAlign = 'left';
}

function drawBiDirectionalGrid(ctx: SKRSContext2D, area: ChartArea, axis: AxisScale) {
	const baseline = area.y + area.height / 2;
	const ticks = 4;
	ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
	ctx.lineWidth = 1;
	ctx.setLineDash([6, 10]);

	ctx.beginPath();
	ctx.moveTo(area.x, baseline);
	ctx.lineTo(area.x + area.width, baseline);
	ctx.stroke();

	ctx.setLineDash([]);
	ctx.fillStyle = 'rgba(148, 163, 184, 0.7)';
	ctx.font = '500 12px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
	ctx.fillText('0', area.x - 28, baseline + 4);
	ctx.setLineDash([6, 10]);

	for (let i = 1; i <= ticks; i++) {
		const value = axis.step * i;
		const offset = (value / axis.max) * (area.height / 2);
		if (offset <= 0) continue;
		const upperY = baseline - offset;
		const lowerY = baseline + offset;

		ctx.beginPath();
		ctx.moveTo(area.x, upperY);
		ctx.lineTo(area.x + area.width, upperY);
		ctx.stroke();
		ctx.beginPath();
		ctx.moveTo(area.x, lowerY);
		ctx.lineTo(area.x + area.width, lowerY);
		ctx.stroke();

		ctx.setLineDash([]);
		ctx.fillStyle = 'rgba(148, 163, 184, 0.7)';
		ctx.fillText(`+${numberFormatter.format(Math.round(value))}`, area.x - 48, upperY + 4);
		ctx.fillText(`-${numberFormatter.format(Math.round(value))}`, area.x - 48, lowerY + 4);
		ctx.setLineDash([6, 10]);
	}

	ctx.setLineDash([]);
}

function drawHorizontalGrid(ctx: SKRSContext2D, area: ChartArea, axis: AxisScale) {
	const ticks = 4;
	ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
	ctx.lineWidth = 1;
	ctx.setLineDash([6, 10]);

	for (let i = 0; i <= ticks; i++) {
		const value = axis.step * i;
		const y = area.y + area.height - (value / axis.max) * area.height;
		ctx.beginPath();
		ctx.moveTo(area.x, y);
		ctx.lineTo(area.x + area.width, y);
		ctx.stroke();

		ctx.fillStyle = 'rgba(148, 163, 184, 0.6)';
		ctx.font = '500 12px "Inter", "Manrope", "Segoe UI", "Noto Sans", sans-serif';
		ctx.setLineDash([]);
		ctx.fillText(numberFormatter.format(Math.round(value)), area.x - 44, y + 4);
		ctx.setLineDash([4, 6]);
	}

	ctx.setLineDash([]);
}

function drawLine(ctx: SKRSContext2D, points: Array<{ x: number; y: number }>, color: string, area?: ChartArea, fillOpacity = 0) {
	if (points.length === 0) return;

	ctx.save();
	ctx.lineJoin = 'round';
	ctx.lineCap = 'round';
	ctx.strokeStyle = color;
	ctx.lineWidth = 3;
	ctx.beginPath();
	points.forEach((point, index) => {
		if (index === 0) {
			ctx.moveTo(point.x, point.y);
		} else {
			ctx.lineTo(point.x, point.y);
		}
	});
	ctx.stroke();

	if (area && fillOpacity > 0) {
		ctx.beginPath();
		ctx.moveTo(points[0].x, area.y + area.height);
		points.forEach((point) => ctx.lineTo(point.x, point.y));
		ctx.lineTo(points[points.length - 1].x, area.y + area.height);
		ctx.closePath();
		ctx.fillStyle = hexToRgba(color, fillOpacity);
		ctx.fill();
	}

	points.forEach((point) => {
		ctx.fillStyle = color;
		ctx.beginPath();
		ctx.arc(point.x, point.y, 4, 0, Math.PI * 2);
		ctx.fill();
	});
	ctx.restore();
}
function roundedRect(ctx: SKRSContext2D, x: number, y: number, width: number, height: number, radius: number, fill: FillInput) {
	ctx.beginPath();
	ctx.moveTo(x + radius, y);
	ctx.lineTo(x + width - radius, y);
	ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
	ctx.lineTo(x + width, y + height - radius);
	ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
	ctx.lineTo(x + radius, y + height);
	ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
	ctx.lineTo(x, y + radius);
	ctx.quadraticCurveTo(x, y, x + radius, y);
	ctx.closePath();
	ctx.fillStyle = fill;
	ctx.fill();
}

function computeAxis(value: number, ticks = 4): AxisScale {
	if (value <= 0) {
		return { max: 1, step: 1 / ticks };
	}

	const exponent = Math.floor(Math.log10(value));
	const magnitude = Math.pow(10, exponent);
	const normalized = value / magnitude;
	let niceNormalized: number;

	if (normalized <= 1) niceNormalized = 1;
	else if (normalized <= 2) niceNormalized = 2;
	else if (normalized <= 5) niceNormalized = 5;
	else niceNormalized = 10;

	const niceMax = niceNormalized * magnitude;
	return { max: niceMax, step: niceMax / ticks };
}

function scaleValue(value: number, axis: AxisScale, height: number): number {
	if (axis.max === 0) return 0;
	return (value / axis.max) * height;
}

function formatLargeNumber(value: number): string {
	if (value >= 1000) {
		return compactFormatter.format(value);
	}
	return numberFormatter.format(value);
}

function formatTimestamp(date: Date): string {
	return longDateFormatter.format(date);
}

function formatDate(date: Date): string {
	return dateFormatter.format(date);
}

function formatPreciseTimestamp(date: Date, timeZone?: string): string {
	const baseOptions: Intl.DateTimeFormatOptions = {
		month: 'short',
		day: 'numeric',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
		timeZoneName: 'short'
	};
	const options = timeZone ? { ...baseOptions, timeZone } : baseOptions;
	return new Intl.DateTimeFormat('en-US', options).format(date);
}

function formatHours(minutes: number): string {
	if (minutes <= 0) return '0 hours';
	const hours = minutes / 60;
	if (hours >= 1) {
		const decimals = hours >= 10 ? 0 : 1;
		return `${Number(hours.toFixed(decimals))} hours`;
	}
	return `${Number((hours * 60).toFixed(0))} min`;
}

function formatMinutesCompact(minutes: number): string {
	if (minutes <= 0) return '0m';
	const hours = minutes / 60;
	if (hours >= 1) {
		const decimals = hours >= 10 ? 0 : 1;
		return `${Number(hours.toFixed(decimals))}h`;
	}
	return `${Math.round(minutes)}m`;
}

function hexToRgba(hex: string, alpha: number): string {
	let sanitized = hex.replace('#', '');
	if (sanitized.length === 3) {
		sanitized = sanitized
			.split('')
			.map((c) => c + c)
			.join('');
	}
	const int = Number.parseInt(sanitized, 16);
	const r = (int >> 16) & 255;
	const g = (int >> 8) & 255;
	const b = int & 255;
	return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
