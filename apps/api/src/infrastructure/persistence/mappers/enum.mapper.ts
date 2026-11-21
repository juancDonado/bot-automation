import type {
  AiProvider as PrismaAiProvider,
  ChannelType as PrismaChannelType,
  ConversationStatus as PrismaConversationStatus,
  MessageDeliveryStatus as PrismaMessageDeliveryStatus,
  MessageDirection as PrismaMessageDirection,
  OrderStatus as PrismaOrderStatus,
} from '@prisma/client';
import type {
  AiProvider,
  ChannelType,
  ConversationStatus,
  MessageDeliveryStatus,
  MessageDirection,
  OrderStatus,
} from '../../../domain';

/**
 * Prisma and domain declare structurally identical enums (same member names
 * and string values) but as nominally distinct TypeScript types. These
 * helpers centralize the cast at the persistence boundary.
 */
export function toPrismaChannelType(channel: ChannelType): PrismaChannelType {
  return channel;
}

export function toDomainChannelType(channel: PrismaChannelType): ChannelType {
  return channel as unknown as ChannelType;
}

export function toPrismaConversationStatus(status: ConversationStatus): PrismaConversationStatus {
  return status;
}

export function toDomainConversationStatus(status: PrismaConversationStatus): ConversationStatus {
  return status as unknown as ConversationStatus;
}

export function toDomainMessageDirection(direction: PrismaMessageDirection): MessageDirection {
  return direction as unknown as MessageDirection;
}

export function toPrismaMessageDirection(direction: MessageDirection): PrismaMessageDirection {
  return direction;
}

export function toPrismaMessageDeliveryStatus(status: MessageDeliveryStatus): PrismaMessageDeliveryStatus {
  return status;
}

export function toDomainMessageDeliveryStatus(status: PrismaMessageDeliveryStatus): MessageDeliveryStatus {
  return status as unknown as MessageDeliveryStatus;
}

export function toDomainOrderStatus(status: PrismaOrderStatus): OrderStatus {
  return status as unknown as OrderStatus;
}

export function toPrismaAiProvider(provider: AiProvider): PrismaAiProvider {
  return provider;
}

export function toDomainAiProvider(provider: PrismaAiProvider): AiProvider {
  return provider as unknown as AiProvider;
}
