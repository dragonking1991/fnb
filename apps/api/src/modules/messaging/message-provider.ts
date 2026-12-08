import { Logger } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/config.js';

export interface OutgoingMessage {
  /** Outbox id: providers must treat it as the idempotency key (retries reuse it). */
  readonly id: string;
  readonly to: string;
  readonly text: string;
}

export interface MessageProvider {
  readonly name: string;
  send(message: OutgoingMessage): Promise<{ readonly ref: string }>;
}

export const MESSAGE_PROVIDER = Symbol('MESSAGE_PROVIDER');

export const maskPhone = (phone: string) => `•••${phone.slice(-3)}`;

/** Development stand-in for Zalo ZNS / SMS: logs metadata only, never the text or full number. */
export class LogMessageProvider implements MessageProvider {
  readonly name = 'log';
  private readonly logger = new Logger('Messaging');

  send(message: OutgoingMessage): Promise<{ ref: string }> {
    this.logger.log(
      { messageId: message.id, to: maskPhone(message.to), length: message.text.length },
      'message delivered (log provider)',
    );
    return Promise.resolve({ ref: `log:${message.id}` });
  }
}

export const messageProvider = {
  provide: MESSAGE_PROVIDER,
  inject: [APP_CONFIG],
  useFactory: (config: AppConfig): MessageProvider | null =>
    config.MESSAGING_PROVIDER === 'log' ? new LogMessageProvider() : null,
};
