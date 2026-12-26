export type AiProvider = 'demo' | 'gemini' | 'openai';
export type AutonomyMode = 'brief_only' | 'confirm_outbound' | 'auto_low_risk';
export type TabKey = 'command' | 'calls' | 'chats' | 'vault';

export interface TranscriptLine {
  speaker: string;
  text: string;
}

export interface ScreenedCall {
  id: string;
  caller_name: string;
  caller_number: string;
  category: 'VIP Client' | 'Delivery' | 'Unknown' | 'Spam';
  status: 'screened' | 'handled' | 'blocked';
  duration_sec: number;
  timestamp: string;
  summary: string;
  ai_action_taken: string;
  transcript: TranscriptLine[];
}

export interface ChatThread {
  id: string;
  channel: 'WhatsApp' | 'Slack' | 'Telegram' | 'SMS';
  sender: string;
  avatar_initials: string;
  unread: boolean;
  priority: 'high' | 'medium' | 'low' | 'blocked';
  timestamp: string;
  last_message: string;
  ai_summary: string;
  suggested_reply: string | null;
  package_name: string;
}

export interface PendingAction {
  id: string;
  type: string;
  title: string;
  channel: string;
  detail: string;
  risk: 'low' | 'medium' | 'high';
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
}

export interface AuditLogItem {
  id: string;
  timestamp: string;
  event: string;
  target: string;
  outcome: string;
  detail: string;
}

export interface BlockedPackageItem {
  package_name: string;
  name: string;
  category: string;
  immutable: boolean;
}

export interface VoiceMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  badge?: string;
}

export interface SecretStatus {
  configured: boolean;
  masked: string;
}

export type SecretKeyName =
  | 'GEMINI_API_KEY'
  | 'OPENAI_API_KEY'
  | 'TWILIO_ACCOUNT_SID'
  | 'TWILIO_AUTH_TOKEN'
  | 'TWILIO_PHONE_NUMBER';

export interface MemoryItem {
  id: string;
  category: string;
  fact: string;
  created_at: string;
}

export interface DashboardState {
  agent: {
    name: string;
    status: string;
    provider: AiProvider;
    voice_persona: string;
    autonomy_mode: AutonomyMode;
    wake_word_enabled: boolean;
    call_screening_enabled: boolean;
  };
  metrics: {
    calls_screened: number;
    unread_priority_chats: number;
    pending_approvals: number;
    blocked_financial_attempts: number;
    redacted_tokens_today: number;
  };
  calls: ScreenedCall[];
  chats: ChatThread[];
  pending_actions: PendingAction[];
  audit_logs: AuditLogItem[];
  blocked_packages: BlockedPackageItem[];
  voice_history: VoiceMessage[];
  secrets_status?: Record<SecretKeyName, SecretStatus>;
  memories?: MemoryItem[];
}

export interface GuardResult {
  allowed: boolean;
  reason: string;
  risk_level: 'safe' | 'sanitized' | 'blocked';
  sanitized_text: string;
  redactions_count: number;
  blocked_app_name?: string | null;
}
