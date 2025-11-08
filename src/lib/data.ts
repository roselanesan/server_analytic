import { container } from '@sapphire/framework';
import { PrismaClient } from '@prisma/client';
import { envIsDefined, envParseString } from '@skyra/env-utilities';
import Redis, { type RedisOptions } from 'ioredis';

const isProduction = process.env.NODE_ENV === 'production';

let prismaInstance: PrismaClient | null = null;
let redisInstance: Redis | null = null;
let servicesRegistered = false;

function createPrismaClient(): PrismaClient {
	const logLevels: Array<'query' | 'error' | 'warn' | 'info'> = isProduction ? ['error'] : ['query', 'error', 'warn'];

	return new PrismaClient({
		datasources: {
			db: {
				url: envParseString('DATABASE_URL')
			}
		},
		log: logLevels
	});
}

function createRedisClient(): Redis {
	const redisOptions: RedisOptions = {
		lazyConnect: true,
		maxRetriesPerRequest: isProduction ? 5 : null
	};

	if (envIsDefined('REDIS_PASSWORD')) {
		redisOptions.password = envParseString('REDIS_PASSWORD');
	}

	return new Redis(envParseString('REDIS_URL'), redisOptions);
}

export function getPrisma(): PrismaClient {
	if (!prismaInstance) {
		prismaInstance = createPrismaClient();
	}

	return prismaInstance;
}

export function getRedis(): Redis {
	if (!redisInstance) {
		redisInstance = createRedisClient();
	}

	return redisInstance;
}

export function registerDataClients(): void {
	if (servicesRegistered) return;
	servicesRegistered = true;

	container.prisma = getPrisma();
	container.redis = getRedis();

	void connectDataClients();

	for (const signal of ['SIGINT', 'SIGTERM'] as const) {
		process.once(signal, async () => {
			try {
				if (container.analytics) {
					container.analytics.stop();
					await container.analytics.flushPending();
				}
			} catch (error) {
				container.logger.error('Failed to flush analytics before shutdown', error);
			}

			await disconnectDataClients();
			process.exit(0);
		});
	}
}

export async function connectDataClients(): Promise<void> {
	try {
		await getPrisma().$connect();
	} catch (error) {
		container.logger.fatal('Failed to connect to Prisma');
		container.logger.fatal(error);
		process.exit(1);
	}

	const redis = getRedis();
	if (redis.status === 'ready' || redis.status === 'connecting') return;

	try {
		await redis.connect();
	} catch (error) {
		container.logger.fatal('Failed to connect to Redis');
		container.logger.fatal(error);
		process.exit(1);
	}
}

export async function disconnectDataClients(): Promise<void> {
	if (prismaInstance) {
		try {
			await prismaInstance.$disconnect();
		} catch (error) {
			container.logger.error('Failed to disconnect Prisma cleanly', error);
		} finally {
			prismaInstance = null;
		}
	}

	if (redisInstance && redisInstance.status !== 'close' && redisInstance.status !== 'end') {
		try {
			await redisInstance.quit();
		} catch (error) {
			container.logger.error('Failed to disconnect Redis cleanly', error);
		} finally {
			redisInstance = null;
		}
	}
}

declare module '@sapphire/pieces' {
	interface Container {
		prisma: PrismaClient;
		redis: Redis;
	}
}
