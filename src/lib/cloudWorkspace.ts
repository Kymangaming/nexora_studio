import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import type { PortfolioHolding, PriceAlert } from '../types/market.ts';
import { db, handleFirestoreError, OperationType } from './firebase.ts';

export interface CloudWorkspaceProfile {
  isPro: boolean;
  plan: 'free' | 'pro' | 'business';
  watchlistIds: string[];
  telegramChatId: string;
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120) || `id-${Date.now()}`;
}

export async function ensureUserWorkspace(
  user: User,
  fallbackWatchlist: string[]
): Promise<CloudWorkspaceProfile> {
  const userRef = doc(db, 'users', user.uid);
  const privateRef = doc(db, 'users', user.uid, 'private', 'info');
  const userPath = `users/${user.uid}`;

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const data = snap.data();
      // Keep private email synced safely
      if (user.email) {
        await setDoc(
          privateRef,
          {
            ownerId: user.uid,
            email: user.email.slice(0, 254),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }
      return {
        isPro: Boolean(data.isPro),
        plan:
          data.plan === 'pro' || data.plan === 'business'
            ? (data.plan as 'pro' | 'business')
            : 'free',
        watchlistIds: Array.isArray(data.watchlistIds)
          ? (data.watchlistIds as string[]).slice(0, 30)
          : fallbackWatchlist.slice(0, 30),
        telegramChatId: typeof data.telegramChatId === 'string' ? data.telegramChatId : '',
      };
    }

    const initialWatchlist = fallbackWatchlist.slice(0, 30);
    const displayName = (user.displayName || user.email?.split('@')[0] || 'کاربر نکسورا').slice(0, 100);

    const batch = writeBatch(db);
    batch.set(userRef, {
      ownerId: user.uid,
      displayName,
      plan: 'free',
      isPro: false,
      watchlistIds: initialWatchlist,
      telegramChatId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (user.email) {
      batch.set(privateRef, {
        ownerId: user.uid,
        email: user.email.slice(0, 254),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    return {
      isPro: false,
      plan: 'free',
      watchlistIds: initialWatchlist,
      telegramChatId: '',
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }
}

export async function saveUserWatchlist(uid: string, watchlistIds: string[]): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      watchlistIds: watchlistIds.slice(0, 30).map((id) => id.slice(0, 64)),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveUserTelegramChatId(uid: string, telegramChatId: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      telegramChatId: telegramChatId.trim().slice(0, 64),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function loadUserAlerts(uid: string): Promise<PriceAlert[]> {
  const path = `users/${uid}/alerts`;
  try {
    const q = query(collection(db, 'users', uid, 'alerts'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        assetId: String(data.assetId || ''),
        symbol: String(data.symbol || ''),
        nameFa: String(data.nameFa || ''),
        condition: data.condition === 'below' ? 'below' : 'above',
        targetPrice: Number(data.targetPrice || 0),
        channel:
          data.channel === 'sms' || data.channel === 'webhook' ? data.channel : 'telegram',
        triggered: Boolean(data.triggered),
        createdAt:
          typeof data.createdAt?.toDate === 'function'
            ? data.createdAt.toDate().toISOString()
            : new Date().toISOString(),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createCloudAlert(uid: string, alert: PriceAlert): Promise<void> {
  const docId = sanitizeId(alert.id);
  const path = `users/${uid}/alerts/${docId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'alerts', docId), {
      ownerId: uid,
      assetId: sanitizeId(alert.assetId).slice(0, 64),
      symbol: alert.symbol.slice(0, 32),
      nameFa: alert.nameFa.slice(0, 100),
      condition: alert.condition,
      targetPrice: Number(alert.targetPrice),
      channel: alert.channel,
      triggered: alert.triggered,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function markCloudAlertTriggered(uid: string, alertId: string): Promise<void> {
  const docId = sanitizeId(alertId);
  const path = `users/${uid}/alerts/${docId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'alerts', docId), {
      triggered: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteCloudAlert(uid: string, alertId: string): Promise<void> {
  const docId = sanitizeId(alertId);
  const path = `users/${uid}/alerts/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'alerts', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function loadUserHoldings(uid: string): Promise<PortfolioHolding[]> {
  const path = `users/${uid}/holdings`;
  try {
    const q = query(collection(db, 'users', uid, 'holdings'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        assetId: String(data.assetId || ''),
        amount: Number(data.amount || 0),
        avgBuyPrice: Number(data.avgBuyPrice || 0),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createCloudHolding(
  uid: string,
  holding: PortfolioHolding
): Promise<void> {
  const docId = sanitizeId(holding.id);
  const path = `users/${uid}/holdings/${docId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'holdings', docId), {
      ownerId: uid,
      assetId: sanitizeId(holding.assetId).slice(0, 64),
      amount: Number(holding.amount),
      avgBuyPrice: Number(holding.avgBuyPrice),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteCloudHolding(uid: string, holdingId: string): Promise<void> {
  const docId = sanitizeId(holdingId);
  const path = `users/${uid}/holdings/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'holdings', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function activateCloudOrder(
  uid: string,
  invoiceId: string,
  planName: string,
  billingCycle: 'monthly' | 'annual'
): Promise<void> {
  const orderId = sanitizeId(invoiceId);
  const path = `orders/${orderId}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'orders', orderId), {
      ownerId: uid,
      invoiceId: invoiceId.slice(0, 32),
      planName: planName.slice(0, 100),
      billingCycle,
      status: 'activated',
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', uid), {
      plan: planName.includes('تجاری') || planName.includes('Business') ? 'business' : 'pro',
      isPro: true,
      lastOrderId: orderId,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
