import type { ErrorResponse } from '@shipshitshow/types';
import { redirect } from 'next/navigation';
import { NextResponse } from 'next/server';
import {
  denialPath,
  evaluateProducerAccess,
  evaluateVincentAccess,
  type ProducerAccess,
  producerDenial,
} from './producer-access';
import { producerSession } from './producer-session';

type Evaluate = (userId: string | null) => ProducerAccess;
type Guard =
  | { ok: true; userId: string }
  | { ok: false; response: NextResponse<ErrorResponse> };

async function getAccess(evaluate: Evaluate): Promise<ProducerAccess> {
  try {
    return evaluate(await producerSession.getUserId());
  } catch {
    return { ok: false, reason: 'signed_out' };
  }
}

async function guardRoute(evaluate: Evaluate): Promise<Guard> {
  const access = await getAccess(evaluate);
  if (access.ok) return access;
  const { status, code, error } = producerDenial(access.reason);
  return {
    ok: false,
    response: NextResponse.json<ErrorResponse>(
      { code, error },
      { headers: { 'Cache-Control': 'no-store' }, status },
    ),
  };
}

async function guardPage(evaluate: Evaluate): Promise<string> {
  const access = await getAccess(evaluate);
  return access.ok ? access.userId : redirect(denialPath(access.reason));
}

const producer: Evaluate = (userId) => evaluateProducerAccess(userId);
const vincent: Evaluate = (userId) => evaluateVincentAccess(userId);

export const getProducerAccess = () => getAccess(producer);
export const requireProducer = () => guardRoute(producer);
export const requireProducerPage = () => guardPage(producer);

/** Every route and page of the personal account goes through one of these. */
export const requireVincent = () => guardRoute(vincent);
export const requireVincentPage = () => guardPage(vincent);
