'use client';
import { useEffect, type Dispatch, type SetStateAction } from 'react';
import type { LeadCrmResumo } from '../../lib/crm';

// Sincroniza alterações recebidas pela navegação, sem substituir o quadro ao voltar à aba.
export function useAtualizarFunil(iniciais: LeadCrmResumo[], setLeads: Dispatch<SetStateAction<LeadCrmResumo[]>>) {
  useEffect(() => { setLeads(iniciais); }, [iniciais, setLeads]);
}
