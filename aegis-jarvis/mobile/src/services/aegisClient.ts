import { Platform } from 'react-native';
import {
  AiProvider,
  AutonomyMode,
  DashboardState,
  GuardResult,
  SecretKeyName,
} from '../types/aegis';

const IMMUTABLE_PACKAGES: Record<string, { name: string; category: string }> = {
  'com.phonepe.app': { name: 'PhonePe', category: 'UPI & Payments' },
  'com.google.android.apps.nbu.paisa.user': { name: 'Google Pay (GPay)', category: 'UPI & Payments' },
  'net.one97.paytm': { name: 'Paytm', category: 'UPI & Payments' },
  'in.org.npci.upiapp': { name: 'BHIM UPI', category: 'UPI & Payments' },
  'com.dreamplug.androidapp': { name: 'CRED', category: 'Credit & Payments' },
  'com.csam.icici.bank.imobile': { name: 'iMobile Pay (ICICI)', category: 'Banking' },
  'com.sbi.lotusintouch': { name: 'YONO SBI', category: 'Banking' },
  'com.snapwork.hdfc': { name: 'HDFC Bank', category: 'Banking' },
  'com.google.android.apps.authenticator2': { name: 'Google Authenticator', category: '2FA / Security' },
  'com.x8bit.bitwarden': { name: 'Bitwarden', category: 'Password Vault' },
};

const FINANCIAL_KEYWORDS = [
  'upi pin',
  'mpin',
  'cvv',
  'debit card',
  'credit card',
  'netbanking',
  'send money',
  'pay ₹',
  'transfer ₹',
  'gpay',
  'phonepe',
  'paytm',
];

export const INITIAL_LOCAL_DASHBOARD: DashboardState = {
  agent: {
    name: 'AEGIS OS',
    status: 'armed',
    provider: 'demo',
    voice_persona: 'Aegis Executive (Calm & Direct)',
    autonomy_mode: 'confirm_outbound',
    wake_word_enabled: true,
    call_screening_enabled: true,
  },
  metrics: {
    calls_screened: 3,
    unread_priority_chats: 2,
    pending_approvals: 2,
    blocked_financial_attempts: 3,
    redacted_tokens_today: 14,
  },
  calls: [
    {
      id: 'call-101',
      caller_name: 'Arjun Mehta',
      caller_number: '+91 98204 11490',
      category: 'VIP Client',
      status: 'screened',
      duration_sec: 42,
      timestamp: '10:14 AM',
      summary: 'Requested moving the Q4 Architecture Sync from 3:00 PM to 4:30 PM today.',
      ai_action_taken: 'Held politely, logged schedule change request, queued calendar update.',
      transcript: [
        { speaker: 'Aegis AI', text: "Hello, you've reached Aegis on behalf of Karthik. Who is calling and how can I help?" },
        { speaker: 'Arjun Mehta', text: 'Hi, Arjun here. Can we push our 3 PM architecture sync to 4:30 PM today?' },
        { speaker: 'Aegis AI', text: "Got it, Arjun. I've noted 4:30 PM and flagged it for immediate confirmation." },
      ],
    },
    {
      id: 'call-102',
      caller_name: 'BlueDart Express',
      caller_number: '+91 80455 29100',
      category: 'Delivery',
      status: 'handled',
      duration_sec: 28,
      timestamp: '09:41 AM',
      summary: 'Courier arriving at main gate in 15 mins; asked to leave parcel with security.',
      ai_action_taken: 'Provided gate drop-off instructions; OTP never requested or shared.',
      transcript: [
        { speaker: 'Aegis AI', text: 'Aegis assistant speaking. Is this a delivery or appointment?' },
        { speaker: 'BlueDart Express', text: 'Delivery for Karthik, arriving at the gate shortly.' },
        { speaker: 'Aegis AI', text: 'Please leave it at Reception Desk B. Thank you.' },
      ],
    },
    {
      id: 'call-103',
      caller_name: 'Unknown Telemarketer',
      caller_number: '+91 14090 88212',
      category: 'Spam',
      status: 'blocked',
      duration_sec: 9,
      timestamp: '09:05 AM',
      summary: 'Automated loan promotion detected within 4 seconds.',
      ai_action_taken: 'Politely terminated call and added prefix to spam watch.',
      transcript: [
        { speaker: 'Aegis AI', text: 'Please state your name and purpose for calling.' },
        { speaker: 'Caller', text: 'Congratulations! You are pre-approved for an instant personal loan...' },
        { speaker: 'Aegis AI', text: 'No promotional calls are accepted. Goodbye.' },
      ],
    },
  ],
  chats: [
    {
      id: 'chat-201',
      channel: 'WhatsApp',
      sender: 'Priya Nair',
      avatar_initials: 'PN',
      unread: true,
      priority: 'high',
      timestamp: '10:21 AM',
      last_message: 'Hey, did you review the enterprise pitch deck? Investor call starts at 2 PM.',
      ai_summary: 'Needs confirmation on pitch deck review before 2:00 PM investor call.',
      suggested_reply: 'Yes, reviewed and added two slides on Zero-Trust security. Ready for 2 PM!',
      package_name: 'com.whatsapp',
    },
    {
      id: 'chat-202',
      channel: 'Slack',
      sender: 'DevOps #prod-alerts',
      avatar_initials: 'DO',
      unread: true,
      priority: 'medium',
      timestamp: '10:08 AM',
      last_message: 'API Gateway p95 latency normalized to 48ms after autoscaler scale-out.',
      ai_summary: 'Production latency alert resolved automatically; no action required.',
      suggested_reply: 'Acknowledged — thanks for the quick confirmation.',
      package_name: 'com.slack',
    },
    {
      id: 'chat-203',
      channel: 'Telegram',
      sender: 'Rohan Verma',
      avatar_initials: 'RV',
      unread: false,
      priority: 'low',
      timestamp: '09:30 AM',
      last_message: "Let's grab coffee near Indiranagar around 6:30 PM if you wrap up early.",
      ai_summary: 'Casual evening meetup suggestion at 6:30 PM.',
      suggested_reply: "Sounds great, I'll confirm once my 4:30 PM sync wraps up.",
      package_name: 'org.telegram.messenger',
    },
    {
      id: 'chat-204',
      channel: 'SMS',
      sender: 'HDFC-BANK (Sanitized)',
      avatar_initials: 'HD',
      unread: false,
      priority: 'blocked',
      timestamp: '08:52 AM',
      last_message: 'Your verification [REDACTED-OTP] was auto-scrubbed by Pre-LLM Guard.',
      ai_summary: 'Sensitive financial SMS locked in local enclave; never sent to AI.',
      suggested_reply: null,
      package_name: 'com.google.android.apps.messaging',
    },
  ],
  pending_actions: [
    {
      id: 'act-301',
      type: 'calendar_reschedule',
      title: 'Move Q4 Architecture Sync to 4:30 PM',
      channel: 'Calendar + WhatsApp',
      detail: "Triggered by Arjun Mehta's screened call. Will update Google Calendar and notify 3 attendees.",
      risk: 'medium',
      status: 'pending',
      created_at: '10:15 AM',
    },
    {
      id: 'act-302',
      type: 'chat_reply',
      title: 'Reply to Priya Nair on WhatsApp',
      channel: 'WhatsApp',
      detail: 'Draft: "Yes, reviewed and added two slides on Zero-Trust security. Ready for 2 PM!"',
      risk: 'low',
      status: 'pending',
      created_at: '10:22 AM',
    },
  ],
  audit_logs: [
    {
      id: 'log-1',
      timestamp: '10:19 AM',
      event: 'Zero-Trust App Lock',
      target: 'PhonePe (com.phonepe.app)',
      outcome: 'BLOCKED',
      detail: 'Accessibility & screen reader auto-suspended on foreground launch.',
    },
    {
      id: 'log-2',
      timestamp: '09:54 AM',
      event: 'Pre-LLM OTP Scrub',
      target: 'SMS Notification Stream',
      outcome: 'SANITIZED',
      detail: 'Redacted 6-digit OTP token locally before context indexing.',
    },
    {
      id: 'log-3',
      timestamp: '09:12 AM',
      event: 'Zero-Trust App Lock',
      target: 'Google Pay (com.google.android.apps.nbu.paisa.user)',
      outcome: 'BLOCKED',
      detail: 'FLAG_SECURE & UPI package guard prevented voice injection.',
    },
  ],
  blocked_packages: [
    ...Object.entries(IMMUTABLE_PACKAGES).map(([package_name, meta]) => ({
      package_name,
      name: meta.name,
      category: meta.category,
      immutable: true,
    })),
    { package_name: 'com.zerodha.kite3', name: 'Zerodha Kite', category: 'Custom Policy', immutable: false },
  ],
  voice_history: [
    {
      id: 'vh-1',
      role: 'user',
      text: 'Aegis, brief me on missed calls and urgent chats.',
      timestamp: '10:22 AM',
    },
    {
      id: 'vh-2',
      role: 'assistant',
      text: 'You have 1 VIP call from Arjun Mehta asking to move the 3 PM sync to 4:30 PM, and an urgent WhatsApp from Priya about the 2 PM investor deck. Both drafts are queued for your one-tap approval.',
      timestamp: '10:22 AM',
      badge: 'Zero-Trust Verified',
    },
  ],
  secrets_status: {
    GEMINI_API_KEY: { configured: false, masked: '' },
    OPENAI_API_KEY: { configured: false, masked: '' },
    TWILIO_ACCOUNT_SID: { configured: false, masked: '' },
    TWILIO_AUTH_TOKEN: { configured: false, masked: '' },
    TWILIO_PHONE_NUMBER: { configured: false, masked: '' },
  },
  memories: [
    {
      id: 'mem-seed1',
      category: 'Schedule',
      fact: 'Prefer deep-work blocks before 12:00 PM; route non-VIP calls to Aegis.',
      created_at: '09:00 AM',
    },
  ],
};

function nowLabel(): string {
  return new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function evaluateLocalGuard(
  packageName: string | null | undefined,
  text: string,
  flagSecure = false,
  hasPasswordField = false,
  customBlocked: string[] = []
): GuardResult {
  const pkg = (packageName || '').trim().toLowerCase();
  if (flagSecure || hasPasswordField) {
    return {
      allowed: false,
      reason: 'Screen marked FLAG_SECURE or contains protected password/PIN input.',
      risk_level: 'blocked',
      sanitized_text: '',
      redactions_count: 0,
      blocked_app_name: pkg || 'Secure Screen',
    };
  }
  if (pkg && IMMUTABLE_PACKAGES[pkg]) {
    const meta = IMMUTABLE_PACKAGES[pkg];
    return {
      allowed: false,
      reason: `Zero-Trust Shield: ${meta.name} (${meta.category}) is permanently locked from agent access.`,
      risk_level: 'blocked',
      sanitized_text: '',
      redactions_count: 0,
      blocked_app_name: meta.name,
    };
  }
  if (pkg && customBlocked.includes(pkg)) {
    return {
      allowed: false,
      reason: `User Security Policy blocked package '${pkg}'.`,
      risk_level: 'blocked',
      sanitized_text: '',
      redactions_count: 0,
      blocked_app_name: pkg,
    };
  }
  const lowered = text.toLowerCase();
  const matchedKw = FINANCIAL_KEYWORDS.find((kw) => lowered.includes(kw));
  if (matchedKw) {
    return {
      allowed: false,
      reason: `Financial intent '${matchedKw}' detected. Payment & transfer execution is strictly disabled.`,
      risk_level: 'blocked',
      sanitized_text: '',
      redactions_count: 0,
      blocked_app_name: 'Payment Guard',
    };
  }

  let redactions = 0;
  let cleaned = text.replace(
    /\b((?:otp|verification\s*code|passcode|pin)\s*(?:is|:|-)?\s*)(\d{4,8})\b/gi,
    (_, p1) => {
      redactions += 1;
      return `${p1}[REDACTED-OTP]`;
    }
  );
  cleaned = cleaned.replace(
    /\b[a-zA-Z0-9._-]+@(?:okaxis|okhdfcbank|okicici|oksbi|ybl|ibl|axl|paytm|upi|apl)\b/gi,
    () => {
      redactions += 1;
      return '[REDACTED-UPI-ID]';
    }
  );

  return {
    allowed: true,
    reason:
      redactions === 0
        ? 'Passed Zero-Trust Pre-LLM Sanitizer.'
        : `Sanitized ${redactions} sensitive token(s) before AI processing.`,
    risk_level: redactions > 0 ? 'sanitized' : 'safe',
    sanitized_text: cleaned,
    redactions_count: redactions,
  };
}

export class AegisApiClient {
  private baseUrl: string;
  public isOnline = false;
  public isWsConnected = false;
  private localState: DashboardState = JSON.parse(JSON.stringify(INITIAL_LOCAL_DASHBOARD));

  constructor(baseUrl = 'http://localhost:8000') {
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  setBaseUrl(url: string) {
    this.baseUrl = url.trim().replace(/\/$/, '');
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  connectLiveSocket(
    onSync: (dashboard: DashboardState) => void,
    onStatus: (wsConnected: boolean) => void
  ): () => void {
    let closedByCaller = false;
    let socket: WebSocket | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (closedByCaller) return;
      try {
        const wsUrl = this.baseUrl.replace(/^http/i, 'ws') + '/ws/live';
        socket = new WebSocket(wsUrl);
        socket.onopen = () => {
          this.isWsConnected = true;
          this.isOnline = true;
          onStatus(true);
        };
        socket.onmessage = (ev) => {
          try {
            const msg = JSON.parse(ev.data);
            if (msg?.type === 'dashboard_sync' && msg.dashboard) {
              this.localState = msg.dashboard;
              onSync(msg.dashboard);
            }
          } catch {
            // ignore malformed frame
          }
        };
        socket.onclose = () => {
          this.isWsConnected = false;
          onStatus(false);
          if (!closedByCaller) {
            retryTimer = setTimeout(connect, 4000);
          }
        };
        socket.onerror = () => {
          socket?.close();
        };
      } catch {
        onStatus(false);
      }
    };

    connect();
    return () => {
      closedByCaller = true;
      if (retryTimer) clearTimeout(retryTimer);
      socket?.close();
    };
  }

  private async request<T>(path: string, options?: RequestInit): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(`${this.baseUrl}${path}`, {
        ...options,
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          ...(options?.headers || {}),
        },
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.detail || `HTTP ${res.status}`);
      }
      this.isOnline = true;
      return (await res.json()) as T;
    } finally {
      clearTimeout(timer);
    }
  }

  async fetchDashboard(): Promise<DashboardState> {
    try {
      const data = await this.request<DashboardState>('/api/dashboard');
      this.localState = data;
      return data;
    } catch {
      this.isOnline = false;
      return this.localState;
    }
  }

  async sendVoiceCommand(text: string): Promise<{
    dashboard: DashboardState;
    reply: string;
    blocked: boolean;
    guard: GuardResult;
  }> {
    try {
      const res = await this.request<{
        result: { reply: string; blocked: boolean; guard: GuardResult };
        dashboard: DashboardState;
      }>('/api/voice/command', {
        method: 'POST',
        body: JSON.stringify({ text }),
      });
      this.localState = res.dashboard;
      return { dashboard: res.dashboard, ...res.result };
    } catch {
      this.isOnline = false;
      const customPkgs = this.localState.blocked_packages.filter((p) => !p.immutable).map((p) => p.package_name);
      const guard = evaluateLocalGuard(null, text, false, false, customPkgs);
      const ts = nowLabel();
      this.localState.voice_history = [
        ...this.localState.voice_history,
        { id: `vh-${Date.now()}-u`, role: 'user', text, timestamp: ts },
      ];

      if (!guard.allowed) {
        this.localState.metrics.blocked_financial_attempts += 1;
        this.localState.audit_logs.unshift({
          id: `log-${Date.now()}`,
          timestamp: ts,
          event: 'Voice Guard Intervention',
          target: guard.blocked_app_name || 'Payment Guard',
          outcome: 'BLOCKED',
          detail: guard.reason,
        });
        const reply = `Action blocked by Zero-Trust Security Shield: ${guard.reason} Payment apps and sensitive credentials remain encrypted and isolated.`;
        this.localState.voice_history.push({
          id: `vh-${Date.now()}-a`,
          role: 'assistant',
          text: reply,
          timestamp: ts,
          badge: 'Blocked by Shield',
        });
        return { dashboard: { ...this.localState }, reply, blocked: true, guard };
      }

      if (guard.redactions_count > 0) {
        this.localState.metrics.redacted_tokens_today += guard.redactions_count;
      }
      const reply = `Processed safely under Local Guard. Directive recorded: "${guard.sanitized_text}".`;
      this.localState.voice_history.push({
        id: `vh-${Date.now()}-a`,
        role: 'assistant',
        text: reply,
        timestamp: ts,
        badge: 'Zero-Trust Verified',
      });
      return { dashboard: { ...this.localState }, reply, blocked: false, guard };
    }
  }

  async uploadVoiceAudio(uri: string): Promise<{
    dashboard: DashboardState;
    reply: string;
    blocked: boolean;
    transcript?: string;
  }> {
    const form = new FormData();
    if (Platform.OS === 'web') {
      const resp = await fetch(uri);
      const blob = await resp.blob();
      form.append('file', blob, 'voice.webm');
    } else {
      form.append('file', {
        uri,
        name: 'voice.m4a',
        type: 'audio/m4a',
      } as unknown as Blob);
    }

    const res = await fetch(`${this.baseUrl}/api/voice/audio`, {
      method: 'POST',
      body: form,
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.detail || `Audio upload failed (${res.status})`);
    }
    this.isOnline = true;
    this.localState = data.dashboard;
    return {
      dashboard: data.dashboard,
      reply: data.result.reply,
      blocked: data.result.blocked,
      transcript: data.result.transcript,
    };
  }

  async saveVaultSecrets(secrets: Partial<Record<SecretKeyName, string>>): Promise<DashboardState> {
    const res = await this.request<{ dashboard: DashboardState }>('/api/vault/secrets', {
      method: 'POST',
      body: JSON.stringify({ secrets }),
    });
    this.localState = res.dashboard;
    return res.dashboard;
  }

  async addMemory(category: string, fact: string): Promise<DashboardState> {
    const res = await this.request<{ dashboard: DashboardState }>('/api/memory', {
      method: 'POST',
      body: JSON.stringify({ category, fact }),
    });
    this.localState = res.dashboard;
    return res.dashboard;
  }

  async deleteMemory(memoryId: string): Promise<DashboardState> {
    const res = await this.request<{ dashboard: DashboardState }>(`/api/memory/${memoryId}`, {
      method: 'DELETE',
    });
    this.localState = res.dashboard;
    return res.dashboard;
  }

  async resolveAction(actionId: string, decision: 'approved' | 'rejected'): Promise<DashboardState> {
    try {
      const res = await this.request<{ dashboard: DashboardState }>(`/api/actions/${actionId}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      this.localState = res.dashboard;
      return res.dashboard;
    } catch {
      this.isOnline = false;
      this.localState.pending_actions = this.localState.pending_actions.map((a) =>
        a.id === actionId ? { ...a, status: decision } : a
      );
      this.localState.metrics.pending_approvals = this.localState.pending_actions.filter(
        (a) => a.status === 'pending'
      ).length;
      return { ...this.localState };
    }
  }

  async simulateIncomingCall(
    caller_name: string,
    category: 'VIP Client' | 'Delivery' | 'Unknown' | 'Spam',
    transcript_reason: string
  ): Promise<DashboardState> {
    try {
      const res = await this.request<{ dashboard: DashboardState }>('/api/calls/simulate', {
        method: 'POST',
        body: JSON.stringify({
          caller_name,
          caller_number: '+91 98112 77409',
          category,
          transcript_reason,
        }),
      });
      this.localState = res.dashboard;
      return res.dashboard;
    } catch {
      this.isOnline = false;
      return { ...this.localState };
    }
  }

  async sendChatReply(chatId: string, replyText: string): Promise<DashboardState> {
    try {
      const res = await this.request<{ dashboard: DashboardState }>(`/api/chats/${chatId}/reply`, {
        method: 'POST',
        body: JSON.stringify({ reply_text: replyText }),
      });
      this.localState = res.dashboard;
      return res.dashboard;
    } catch {
      this.isOnline = false;
      return { ...this.localState };
    }
  }

  async testSecurityGuard(
    packageName: string,
    text: string,
    flagSecure = false
  ): Promise<{ guard: GuardResult; dashboard: DashboardState }> {
    try {
      const res = await this.request<{ guard: GuardResult; dashboard: DashboardState }>('/api/security/test-guard', {
        method: 'POST',
        body: JSON.stringify({ package_name: packageName || null, text, flag_secure: flagSecure }),
      });
      this.localState = res.dashboard;
      return res;
    } catch {
      this.isOnline = false;
      const customPkgs = this.localState.blocked_packages.filter((p) => !p.immutable).map((p) => p.package_name);
      const guard = evaluateLocalGuard(packageName, text, flagSecure, false, customPkgs);
      return { guard, dashboard: { ...this.localState } };
    }
  }

  async addBlockedPackage(packageName: string): Promise<DashboardState> {
    const pkg = packageName.trim().toLowerCase();
    if (!pkg) return this.localState;
    try {
      const res = await this.request<{ dashboard: DashboardState }>('/api/security/blocklist', {
        method: 'POST',
        body: JSON.stringify({ package_name: pkg }),
      });
      this.localState = res.dashboard;
      return res.dashboard;
    } catch {
      this.isOnline = false;
      return { ...this.localState };
    }
  }

  async updateSettings(patch: {
    provider?: AiProvider;
    autonomy_mode?: AutonomyMode;
    wake_word_enabled?: boolean;
    call_screening_enabled?: boolean;
  }): Promise<DashboardState> {
    try {
      const res = await this.request<{ dashboard: DashboardState }>('/api/settings', {
        method: 'POST',
        body: JSON.stringify(patch),
      });
      this.localState = res.dashboard;
      return res.dashboard;
    } catch {
      this.isOnline = false;
      this.localState.agent = { ...this.localState.agent, ...patch };
      return { ...this.localState };
    }
  }
}

export const aegisClient = new AegisApiClient();
