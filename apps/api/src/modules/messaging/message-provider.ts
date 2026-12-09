import { Logger } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/config.js';

export interface OutgoingMessage {
  /** Stable outbox id; delivery is at-least-once when a provider cannot deduplicate it. */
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

export class TwilioMessageProvider implements MessageProvider {
  readonly name = 'twilio';
  constructor(
    private readonly sid: string,
    private readonly token: string,
    private readonly from: string,
  ) {}
  async send(message: OutgoingMessage): Promise<{ ref: string }> {
    let response: Response;
    try {
      response = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${this.sid}/Messages.json`,
        {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(10_000),
          headers: {
            authorization: `Basic ${Buffer.from(`${this.sid}:${this.token}`).toString('base64')}`,
            'content-type': 'application/x-www-form-urlencoded',
          },
          body: new URLSearchParams({ To: message.to, From: this.from, Body: message.text }),
        },
      );
    } catch {
      throw Object.assign(new Error('Message provider connection failed'), {
        code: 'provider_connection',
      });
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw Object.assign(new Error('Message provider rejected request'), {
        code: `provider_http_${response.status}`,
      });
    }
    let value: unknown;
    try {
      value = await response.json();
    } catch {
      throw Object.assign(new Error('Invalid message provider response'), {
        code: 'provider_response',
      });
    }
    if (
      !value ||
      typeof value !== 'object' ||
      !('sid' in value) ||
      typeof value.sid !== 'string' ||
      !/^SM[0-9a-fA-F]{32}$/.test(value.sid)
    )
      throw Object.assign(new Error('Invalid message provider reference'), {
        code: 'provider_response',
      });
    return { ref: value.sid };
  }
}

export const messageProvider = {
  provide: MESSAGE_PROVIDER,
  inject: [APP_CONFIG],
  useFactory: (config: AppConfig): MessageProvider | null => {
    if (config.MESSAGING_PROVIDER === 'log') return new LogMessageProvider();
    if (config.MESSAGING_PROVIDER === 'twilio') {
      if (!config.TWILIO_ACCOUNT_SID || !config.TWILIO_AUTH_TOKEN || !config.TWILIO_FROM_NUMBER)
        throw new Error('Twilio messaging credentials are missing');
      return new TwilioMessageProvider(
        config.TWILIO_ACCOUNT_SID,
        config.TWILIO_AUTH_TOKEN,
        config.TWILIO_FROM_NUMBER,
      );
    }
    return null;
  },
};
