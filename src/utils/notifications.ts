import { AppNotification, AuthSession, FamilyMember, TaskItem, UserRole } from '../types';

export const normalizeMemberName = (raw?: string): string => {
  if (!raw) return '';
  return raw
    .replace(/[\u200c\u200d\u200e\u200f]/g, ' ')
    .replace(/[يی]/g, 'ی')
    .replace(/[كک]/g, 'ک')
    .replace(/[ةه]/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
};

export const normalizeAuthStr = (raw?: string): string => {
  if (!raw) return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d).toString())
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString());
};

export const resolveCurrentUserMember = (
  familyMembers: FamilyMember[],
  authSession?: AuthSession | null
): FamilyMember | undefined => {
  if (authSession) {
    const normSessionName = normalizeMemberName(authSession.name);
    const normUsername = normalizeAuthStr(authSession.username);
    const normIdentifier = normalizeAuthStr(authSession.identifier);

    const exactMatch = familyMembers.find((m) => {
      const mExt = m as FamilyMember & { uid?: string; userId?: string; username?: string };
      if (authSession.userId && (mExt.uid === authSession.userId || mExt.userId === authSession.userId)) {
        return true;
      }
      const mUsername = normalizeAuthStr(mExt.username);
      if (mUsername && ((normUsername && mUsername === normUsername) || (normIdentifier && mUsername === normIdentifier))) {
        return true;
      }
      if (normSessionName && normalizeMemberName(m.name) === normSessionName) return true;
      if (normIdentifier) {
        if (m.email && normalizeAuthStr(m.email) === normIdentifier) return true;
        if (m.phone && normalizeAuthStr(m.phone) === normIdentifier) return true;
      }
      return false;
    });
    return exactMatch;
  }

  return familyMembers.find((m) => m.isCurrentUser) || familyMembers[0];
};

export const isBroadcastNotification = (notif: AppNotification): boolean => {
  if (notif.targetMemberId === 'all') return true;
  const target = normalizeMemberName(notif.targetMemberName);
  return !target || target === 'همه اعضای خانواده' || target === 'همه' || target === 'all';
};

export const isNotificationSentByUser = (
  notif: AppNotification,
  userName?: string
): boolean => {
  const normSender = normalizeMemberName(notif.senderName);
  const normUser = normalizeMemberName(userName);
  return Boolean(normSender && normUser && normSender === normUser);
};

export const isNotificationTargetedToUser = (
  notif: AppNotification,
  opts: {
    userName?: string;
    memberId?: string;
    userRole?: UserRole;
  }
): boolean => {
  const activeNorm = normalizeMemberName(opts.userName);
  const targetNorm = normalizeMemberName(notif.targetMemberName);

  // If explicitly targeted by member ID (and not 'all')
  if (notif.targetMemberId && notif.targetMemberId !== 'all') {
    if (opts.memberId && notif.targetMemberId === opts.memberId) {
      return true;
    }
    if (activeNorm && targetNorm) {
      const parts = targetNorm.split(/[،,]/).map((p) => normalizeMemberName(p));
      if (parts.some((p) => p === activeNorm)) return true;
    }
    return false;
  }

  // Broadcast / Home-wide notifications
  if (
    notif.targetMemberId === 'all' ||
    !targetNorm ||
    targetNorm === 'همه اعضای خانواده' ||
    targetNorm === 'همه' ||
    targetNorm === 'all'
  ) {
    return true;
  }

  // Manager / Admin specific alerts (e.g. due_alert or task_completed)
  const isManager = opts.userRole === 'owner' || opts.userRole === 'admin';
  const parts = targetNorm.split(/[،,]/).map((p) => normalizeMemberName(p)).filter(Boolean);

  if (isManager && parts.some((p) => p === 'مدیر خانه' || p === 'مدیر' || p === 'manager')) {
    return true;
  }

  if (!activeNorm) return false;

  // Strict full-name match across comma-separated recipients (never substring match!)
  return parts.some((part) => part === activeNorm);
};

export const shouldShowSidePopupForUser = (
  notif: AppNotification,
  opts: {
    userName?: string;
    memberId?: string;
    userRole?: UserRole;
  }
): boolean => {
  if (!isNotificationTargetedToUser(notif, opts)) return false;

  // Avoid popping up redundant self-broadcasts to the member who just sent a list/task to "همه اعضای خانواده"
  const sentBySelf = isNotificationSentByUser(notif, opts.userName);
  if (
    sentBySelf &&
    (notif.targetMemberId === 'all' ||
      normalizeMemberName(notif.targetMemberName) === 'همه اعضای خانواده' ||
      normalizeMemberName(notif.targetMemberName) === 'همه')
  ) {
    return false;
  }

  return true;
};

/**
 * Strictly checks whether a user is allowed to mark a task as completed.
 * Only tasks explicitly assigned to the user's member ID/name, or shared with "all",
 * can be marked completed by that user.
 */
export const canUserCompleteTask = (
  task: Pick<TaskItem, 'assignedToMemberId' | 'assignedToMemberName'>,
  opts: {
    memberId?: string;
    userName?: string;
  }
): boolean => {
  const targetNameNorm = normalizeMemberName(task.assignedToMemberName);
  if (
    task.assignedToMemberId === 'all' ||
    !task.assignedToMemberId ||
    targetNameNorm === 'همه اعضای خانواده' ||
    targetNameNorm === 'همه'
  ) {
    return true;
  }

  if (opts.memberId && task.assignedToMemberId === opts.memberId) {
    return true;
  }

  const userNameNorm = normalizeMemberName(opts.userName);
  if (userNameNorm && targetNameNorm && userNameNorm === targetNameNorm) {
    return true;
  }

  return false;
};
