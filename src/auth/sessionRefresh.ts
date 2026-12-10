import type { Session } from './Session';
import { ApiError } from '../services/http';

type Tokens = { accessToken: string; refreshToken: string };

// Each login has its own generation and token lineage. Old requests must never
// borrow credentials from a later login, even when it is the same account.
export function createSessionRefresh(refresh: (token: string) => Promise<Tokens | undefined>, publish: (session: Session) => void) {
  let session: Session | null = null;
  let generation = 0;
  let lineage = new Set<string>();
  let pending: { generation: number; promise: Promise<string | null> } | null = null;
  return {
    get: () => session,
    set(next: Session | null) {
      if (next?.accessToken !== session?.accessToken || next?.refreshToken !== session?.refreshToken) {
        generation++;
        lineage = new Set(next ? [next.accessToken] : []);
      }
      session = next;
    },
    async renew(expiredToken: string): Promise<string | null> {
      const current = session;
      if (!current || !lineage.has(expiredToken)) throw new Error('로그인 세션이 변경되어 요청을 취소했어요.');
      if (current.accessToken !== expiredToken) return current.accessToken;
      const started = generation;
      if (pending?.generation === started) return pending.promise;
      const promise = (async () => {
        try {
          const tokens = await refresh(current.refreshToken);
          if (generation !== started) throw new Error('로그인 세션이 변경되어 요청을 취소했어요.');
          if (!tokens?.accessToken || !tokens.refreshToken) throw new Error('인증 갱신 응답을 확인할 수 없어요.');
          session = { ...session!, ...tokens };
          lineage.add(tokens.accessToken);
          publish(session);
          return tokens.accessToken;
        } catch (error) {
          if (generation !== started) throw new Error('로그인 세션이 변경되어 요청을 취소했어요.');
          if (error instanceof ApiError && (error.status === 401 || error.status === 403)) return null;
          throw error;
        }
      })();
      pending = { generation: started, promise };
      try { return await promise; } finally { if (pending?.promise === promise) pending = null; }
    },
  };
}
