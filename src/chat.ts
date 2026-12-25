import { useQuery } from '@tanstack/react-query';
import { useAuth } from './AuthContext';
import { api } from './api';

/** Unread class-stream messages across every class the signed-in user can see. */
export function useChatUnread() {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: ['chat-summary', user?.id],
    queryFn: api.chatSummary,
    enabled: !!user,
    refetchInterval: 15000,
  });
  return query.data?.totalUnread ?? 0;
}
