import {
  collection,
  addDoc as _addDoc,
  updateDoc as _updateDoc,
  deleteDoc as _deleteDoc,
  doc,
  getDocs,
  getDoc,
  onSnapshot,
  query,
  where,
  setDoc as _setDoc,
  deleteField,
} from 'firebase/firestore';
import { db } from './firebase';

// ─── Cache em memória das leituras de coleção inteira ─────────────────────────
// As funções *Historico() / listas fixas leem a coleção toda e são chamadas em
// todo load de aba e refoco. Guardamos o resultado por um TTL curto para não
// re-ler a mesma coisa repetidamente. Qualquer escrita limpa o cache (ver os
// wrappers abaixo), então o load() logo após um add/edit já enxerga o dado novo.
const CACHE_TTL_MS = 300_000; // 5 min — dentro da sessão evita re-ler o mesmo
const cache = new Map<string, { at: number; data: unknown }>();

async function cachedCollection<T>(name: string): Promise<T[]> {
  const hit = cache.get(name);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.data as T[];
  const snap = await getDocs(collection(db, name));
  const data = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as T[];
  cache.set(name, { at: Date.now(), data });
  return data;
}

// Descobre o nome da coleção a partir do ref passado à escrita (CollectionReference
// no addDoc; DocumentReference no set/update/delete) para invalidar SÓ ela.
function nomeColecao(ref: unknown): string | null {
  const r = ref as { type?: string; id?: string; parent?: { id?: string } } | undefined;
  if (!r || typeof r !== 'object') return null;
  if (r.type === 'collection') return r.id ?? null;
  if (r.type === 'document') return r.parent?.id ?? null;
  return null;
}
// Invalida só a coleção afetada (mantém as outras quentes); se não der pra
// identificar, limpa tudo por segurança.
function invalidar(ref: unknown) {
  const nome = nomeColecao(ref);
  if (nome) cache.delete(nome);
  else cache.clear();
}

// Wrappers das escritas: invalidam a coleção afetada antes de gravar, para que a
// próxima leitura reflita a mudança. Como todo add/set/update/delete passa por
// aqui, os call sites não precisam saber do cache.
const addDoc: typeof _addDoc = ((...args: Parameters<typeof _addDoc>) => {
  invalidar(args[0]);
  return _addDoc(...args);
}) as typeof _addDoc;
const setDoc: typeof _setDoc = ((...args: unknown[]) => {
  invalidar(args[0]);
  return (_setDoc as (...a: unknown[]) => unknown)(...args);
}) as typeof _setDoc;
const updateDoc: typeof _updateDoc = ((...args: unknown[]) => {
  invalidar(args[0]);
  return (_updateDoc as (...a: unknown[]) => unknown)(...args);
}) as typeof _updateDoc;
const deleteDoc: typeof _deleteDoc = ((...args: Parameters<typeof _deleteDoc>) => {
  invalidar(args[0]);
  return _deleteDoc(...args);
}) as typeof _deleteDoc;
import type {
  Entrada, Distribuicao, SaqueReserva, MetaReserva, Conta, CategoriaContaConfig,
  Cartao, CategoriaCompra, CompraParcelada, FaturaCartao,
  CategoriaEmpresa, CustoEmpresa, FaturaEmpresa, Meta, NotaMes, Recebedor,
} from './types';
import { DEFAULT_CARTOES, DEFAULT_CATEGORIAS } from './cartoes';

const DEFAULT_CATEGORIAS_EMPRESA: Omit<CategoriaEmpresa, 'id'>[] = [
  { nome: 'DAS',          cor: '#38bdf8' },
  { nome: 'DARF',         cor: '#0ea5e9' },
  { nome: 'Renegociação', cor: '#0284c7' },
];

// ─── Entradas ───────────────────────────────────────────────────────────────

export async function getEntradas(mes: number, ano: number): Promise<Entrada[]> {
  const q = query(collection(db, 'entradas'), where('mes', '==', mes), where('ano', '==', ano));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Entrada));
}

export async function getEntradasHistorico(): Promise<Entrada[]> {
  return cachedCollection<Entrada>('entradas');
}

export async function addEntrada(e: Omit<Entrada, 'id'>): Promise<void> {
  await addDoc(collection(db, 'entradas'), e);
}

export async function updateEntrada(id: string, e: Omit<Entrada, 'id'>): Promise<void> {
  await setDoc(doc(db, 'entradas', id), e);
}

export async function deleteEntrada(id: string): Promise<void> {
  await deleteDoc(doc(db, 'entradas', id));
}

// ─── Distribuição ───────────────────────────────────────────────────────────

export async function getDistribuicao(mes: number, ano: number): Promise<Distribuicao | null> {
  const q = query(
    collection(db, 'distribuicoes'),
    where('mes', '==', mes),
    where('ano', '==', ano),
  );
  const snap = await getDocs(q);
  if (snap.empty) return null;
  return { id: snap.docs[0].id, ...snap.docs[0].data() } as Distribuicao;
}

export async function saveDistribuicao(d: Omit<Distribuicao, 'id'>, id?: string): Promise<void> {
  if (id) {
    await setDoc(doc(db, 'distribuicoes', id), d);
  } else {
    await addDoc(collection(db, 'distribuicoes'), d);
  }
}

export async function getDistribuicoesHistorico(): Promise<Distribuicao[]> {
  return cachedCollection<Distribuicao>('distribuicoes');
}

// ─── Saques de Reserva ────────────────────────────────────────────────────────

export async function getSaquesReserva(mes: number, ano: number): Promise<SaqueReserva[]> {
  const q = query(collection(db, 'saques_reserva'), where('mes', '==', mes), where('ano', '==', ano));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as SaqueReserva));
}

export async function getSaquesReservaHistorico(): Promise<SaqueReserva[]> {
  return cachedCollection<SaqueReserva>('saques_reserva');
}

export async function addSaqueReserva(s: Omit<SaqueReserva, 'id'>): Promise<void> {
  await addDoc(collection(db, 'saques_reserva'), s);
}

export async function updateSaqueReserva(id: string, s: Omit<SaqueReserva, 'id'>): Promise<void> {
  await setDoc(doc(db, 'saques_reserva', id), s);
}

export async function deleteSaqueReserva(id: string): Promise<void> {
  await deleteDoc(doc(db, 'saques_reserva', id));
}

// ─── Metas de Reserva ─────────────────────────────────────────────────────────

export async function getMetasReserva(): Promise<MetaReserva[]> {
  return cachedCollection<MetaReserva>('metas_reserva');
}

// Upsert por reserva: grava a meta (cria ou atualiza pelo id existente). valor <= 0
// remove a meta.
export async function saveMetaReserva(categoria: MetaReserva['categoria'], valor: number, id?: string): Promise<void> {
  if (valor <= 0) {
    if (id) await deleteDoc(doc(db, 'metas_reserva', id));
    return;
  }
  if (id) await setDoc(doc(db, 'metas_reserva', id), { categoria, valor });
  else    await addDoc(collection(db, 'metas_reserva'), { categoria, valor });
}

// ─── Contas ─────────────────────────────────────────────────────────────────

export async function getContas(mes: number, ano: number): Promise<Conta[]> {
  const q = query(collection(db, 'contas'), where('mes', '==', mes), where('ano', '==', ano));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Conta));
}

// Todas as parcelas de uma conta parcelada/fixa, para acompanhamento
export async function getContasPorGrupo(grupoId: string): Promise<Conta[]> {
  const q = query(collection(db, 'contas'), where('grupoId', '==', grupoId));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Conta));
}

function makeGrupoId() {
  return `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

// Grava uma doc por parcela restante; fixas propagam 24 meses à frente
export async function addConta(c: Omit<Conta, 'id'>): Promise<void> {
  if (c.parcelaAtual && c.totalParcelas) {
    const grupoId = makeGrupoId();
    const remaining = c.totalParcelas - c.parcelaAtual + 1;
    await Promise.all(
      Array.from({ length: remaining }, (_, i) => {
        const { mes, ano } = addMonths(c.mes, c.ano, i);
        return addDoc(collection(db, 'contas'), {
          ...c, grupoId, parcelaAtual: c.parcelaAtual! + i, mes, ano, status: 'pendente',
        });
      }),
    );
    return;
  }
  if (c.fixa) {
    const grupoId = makeGrupoId();
    await Promise.all([
      addDoc(collection(db, 'contas'), { ...c, grupoId }),
      ...Array.from({ length: 24 }, (_, i) => {
        const { mes, ano } = addMonths(c.mes, c.ano, i + 1);
        return addDoc(collection(db, 'contas'), { ...c, grupoId, mes, ano, status: 'pendente' });
      }),
    ]);
    return;
  }
  await addDoc(collection(db, 'contas'), c);
}

export async function updateConta(id: string, c: Omit<Conta, 'id'>): Promise<void> {
  await setDoc(doc(db, 'contas', id), c);
}

export async function updateContaStatus(id: string, status: 'pago' | 'pendente'): Promise<void> {
  await updateDoc(doc(db, 'contas', id), { status });
}

// Ativa/desativa fixa: cria 24 cópias ou apaga todas as futuras do mesmo grupoId
export async function toggleContaFixa(id: string, conta: Conta, tornarFixa: boolean): Promise<void> {
  const { id: _id, grupoId: _grupoId, ...data } = conta;
  if (tornarFixa) {
    const grupoId = makeGrupoId();
    await Promise.all([
      setDoc(doc(db, 'contas', id), { ...data, fixa: true, grupoId }),
      ...Array.from({ length: 24 }, (_, i) => {
        const { mes, ano } = addMonths(conta.mes, conta.ano, i + 1);
        return addDoc(collection(db, 'contas'), {
          ...data, fixa: true, grupoId, mes, ano, status: 'pendente',
        });
      }),
    ]);
  } else {
    await setDoc(doc(db, 'contas', id), { ...data, fixa: false });
    if (conta.grupoId) {
      const snap = await getDocs(query(collection(db, 'contas'), where('grupoId', '==', conta.grupoId)));
      const currentAbs = conta.ano * 12 + conta.mes;
      await Promise.all(
        snap.docs
          .filter((d) => { const x = d.data(); return d.id !== id && (x.ano * 12 + x.mes) > currentAbs; })
          .map((d) => deleteDoc(d.ref)),
      );
    }
  }
}

export async function deleteConta(id: string): Promise<void> {
  await deleteDoc(doc(db, 'contas', id));
}

// Atualiza a conta e todos os meses futuros com o mesmo grupoId
export async function updateContaAndFuture(id: string, conta: Conta, data: Omit<Conta, 'id'>): Promise<void> {
  await setDoc(doc(db, 'contas', id), data);
  if (conta.grupoId) {
    const snap = await getDocs(query(collection(db, 'contas'), where('grupoId', '==', conta.grupoId)));
    const currentAbs = conta.ano * 12 + conta.mes;
    await Promise.all(
      snap.docs
        .filter((d) => { const x = d.data(); return d.id !== id && (x.ano * 12 + x.mes) > currentAbs; })
        .map((d) => {
          const prev = d.data();
          return setDoc(d.ref, {
            ...data,
            mes: prev.mes,
            ano: prev.ano,
            status: prev.status,
            grupoId: conta.grupoId,
            ...(prev.parcelaAtual  != null ? { parcelaAtual:  prev.parcelaAtual  } : {}),
            ...(prev.totalParcelas != null ? { totalParcelas: prev.totalParcelas } : {}),
          });
        }),
    );
  }
}

// Todas as contas futuras da mesma série (grupoId), exceto a própria
export async function getContasFuturasDoGrupo(original: Conta): Promise<Conta[]> {
  if (!original.grupoId) return [];
  const snap = await getDocs(query(collection(db, 'contas'), where('grupoId', '==', original.grupoId)));
  // "Futura" é definida pelo NÚMERO da parcela, não pelo mês: séries corrompidas
  // podem ter meses desalinhados, mas a posição da parcela é confiável. Assim a
  // contagem reflete os órfãos e dispara o reparcelamento que conserta a série.
  const parcelaCorrente = original.parcelaAtual ?? 1;
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() } as Conta))
    .filter((d) => d.id !== original.id && (d.parcelaAtual ?? 0) > parcelaCorrente);
}

// Reparcelamento: quando o número de parcelas muda na edição, reconstrói a série.
// Mantém as passadas (com os novos dados), apaga as futuras antigas e recria conforme o novo total.
export async function updateContaReparcelada(id: string, c: Omit<Conta, 'id'>, original: Conta): Promise<void> {
  const grupoId = original.grupoId ?? makeGrupoId();
  const parcelaCorrente = c.parcelaAtual ?? 1;
  const doGrupo = original.grupoId
    ? (await getContasPorGrupo(original.grupoId)).filter((d) => d.id !== original.id)
    : [];
  const { mes: _mes, ano: _ano, parcelaAtual: _parcelaAtual, status: _status, ...serie } = c;

  // parcela editada (âncora): define mês/parcela de referência da série
  await setDoc(doc(db, 'contas', id), { ...c, grupoId });

  // Classificação pela POSIÇÃO da parcela (não pelo mês) — mês pode estar
  // desalinhado em séries já corrompidas. Mantém no máximo uma doc por parcela
  // passada (< corrente); tudo o que for >= corrente ou duplicado é apagado e
  // recriado do zero a partir da âncora. Assim a série se auto-corrige.
  const passadasVistas = new Set<number>();
  await Promise.all(doGrupo.map((d) => {
    const p = d.parcelaAtual ?? 0;
    const duplicada = passadasVistas.has(p);
    if (p >= parcelaCorrente || duplicada) return deleteDoc(doc(db, 'contas', d.id!));
    passadasVistas.add(p);
    // Recalcula o mês da parcela passada a partir da âncora, corrigindo drift.
    const pos = addMonths(c.mes, c.ano, p - parcelaCorrente);
    return setDoc(doc(db, 'contas', d.id!), { ...serie, mes: pos.mes, ano: pos.ano, parcelaAtual: p, status: d.status, grupoId }, { merge: true });
  }));

  // recria as parcelas seguintes conforme o novo total
  const restantes = (c.totalParcelas ?? 1) - parcelaCorrente;
  await Promise.all(Array.from({ length: Math.max(0, restantes) }, (_, i) => {
    const pos = addMonths(c.mes, c.ano, i + 1);
    return addDoc(collection(db, 'contas'), {
      ...serie, grupoId, parcelaAtual: parcelaCorrente + i + 1, mes: pos.mes, ano: pos.ano, status: 'pendente',
    });
  }));
}

// Apaga a conta e todos os meses futuros com o mesmo grupoId
export async function deleteContaAndFuture(id: string, conta: Conta): Promise<void> {
  await deleteDoc(doc(db, 'contas', id));
  if (conta.grupoId) {
    const snap = await getDocs(query(collection(db, 'contas'), where('grupoId', '==', conta.grupoId)));
    const currentAbs = conta.ano * 12 + conta.mes;
    await Promise.all(
      snap.docs
        .filter((d) => { const x = d.data(); return d.id !== id && (x.ano * 12 + x.mes) > currentAbs; })
        .map((d) => deleteDoc(d.ref)),
    );
  }
}

export async function getContasHistorico(): Promise<Conta[]> {
  return cachedCollection<Conta>('contas');
}

// ─── Categorias de Contas ────────────────────────────────────────────────────

const DEFAULT_CATEGORIAS_CONTAS: Omit<CategoriaContaConfig, 'id'>[] = [
  { nome: 'Moradia',     cor: '#6366f1', icone: 'casa' },
  { nome: 'Alimentação', cor: '#16a34a', icone: 'comida' },
  { nome: 'Transporte',  cor: '#3b82f6', icone: 'carro' },
  { nome: 'Saúde',       cor: '#10b981', icone: 'saude' },
  { nome: 'Filhos',      cor: '#f97316', icone: 'filhos' },
  { nome: 'Planos',      cor: '#14b8a6', icone: 'planos' },
  { nome: 'Lazer',       cor: '#ec4899', icone: 'entretenimento' },
  { nome: 'Educação',    cor: '#8b5cf6', icone: 'educacao' },
  { nome: 'Outros',      cor: '#94a3b8', icone: 'outro' },
];

export async function getCategoriasContas(): Promise<CategoriaContaConfig[]> {
  const list = await cachedCollection<CategoriaContaConfig>('categorias_contas');
  if (list.length) return list;
  await Promise.all(DEFAULT_CATEGORIAS_CONTAS.map((c) => addDoc(collection(db, 'categorias_contas'), c)));
  return cachedCollection<CategoriaContaConfig>('categorias_contas');
}

export async function addCategoriaContas(c: Omit<CategoriaContaConfig, 'id'>): Promise<void> {
  await addDoc(collection(db, 'categorias_contas'), c);
}

export async function updateCategoriaContas(id: string, c: Omit<CategoriaContaConfig, 'id'>): Promise<void> {
  await updateDoc(doc(db, 'categorias_contas', id), c as Record<string, unknown>);
}

// Adiciona as categorias de contas padrão que ainda não existem (compara pelo nome).
export async function addCategoriasContasSugeridas(): Promise<void> {
  const existentes = await cachedCollection<CategoriaContaConfig>('categorias_contas');
  const nomes = new Set(existentes.map((c) => c.nome.trim().toLowerCase()));
  const faltantes = DEFAULT_CATEGORIAS_CONTAS.filter((c) => !nomes.has(c.nome.trim().toLowerCase()));
  await Promise.all(faltantes.map((c) => addDoc(collection(db, 'categorias_contas'), c)));
}

export async function deleteCategoriaContas(id: string): Promise<void> {
  await deleteDoc(doc(db, 'categorias_contas', id));
}

// ─── Recebedores Pix ──────────────────────────────────────────────────────────

export async function getRecebedores(): Promise<Recebedor[]> {
  return cachedCollection<Recebedor>('recebedores');
}

export async function addRecebedor(r: Omit<Recebedor, 'id'>): Promise<void> {
  await addDoc(collection(db, 'recebedores'), r);
}

export async function updateRecebedor(id: string, r: Omit<Recebedor, 'id'>): Promise<void> {
  await setDoc(doc(db, 'recebedores', id), r);
}

export async function deleteRecebedor(id: string): Promise<void> {
  await deleteDoc(doc(db, 'recebedores', id));
}

// Vincula (ou desvincula, com recebedorId = null) um recebedor a uma conta.
// Se a conta for fixa/parcelada (tem grupoId), propaga para todas as ocorrências
// do grupo — o recebedor é o mesmo em todos os meses.
export async function setContaRecebedor(conta: Conta, recebedorId: string | null): Promise<void> {
  const valor = recebedorId ?? deleteField();
  if (conta.grupoId) {
    const snap = await getDocs(query(collection(db, 'contas'), where('grupoId', '==', conta.grupoId)));
    await Promise.all(snap.docs.map((d) => updateDoc(d.ref, { recebedorId: valor })));
  } else {
    await updateDoc(doc(db, 'contas', conta.id!), { recebedorId: valor });
  }
}

// ─── Cartões ────────────────────────────────────────────────────────────────

export async function getCartoes(): Promise<Cartao[]> {
  const list = await cachedCollection<Cartao>('cartoes');
  if (list.length) return list;
  // Seed na primeira vez
  await Promise.all(DEFAULT_CARTOES.map((c) => addDoc(collection(db, 'cartoes'), c)));
  return cachedCollection<Cartao>('cartoes');
}

export async function addCartao(c: Omit<Cartao, 'id'>): Promise<void> {
  await addDoc(collection(db, 'cartoes'), c);
}

export async function updateCartao(id: string, c: Omit<Cartao, 'id'>): Promise<void> {
  await setDoc(doc(db, 'cartoes', id), c);
}

export async function deleteCartao(id: string): Promise<void> {
  await deleteDoc(doc(db, 'cartoes', id));
}

// Vincula (ou desvincula, com recebedorId = null) um recebedor Pix ao cartão,
// para gerar o "copia e cola" da fatura na aba Contas.
export async function setCartaoRecebedor(cartaoId: string, recebedorId: string | null): Promise<void> {
  await updateDoc(doc(db, 'cartoes', cartaoId), { recebedorId: recebedorId ?? deleteField() });
}

// ─── Categorias de Compra ────────────────────────────────────────────────────

export async function getCategorias(): Promise<CategoriaCompra[]> {
  const list = await cachedCollection<CategoriaCompra>('categorias');
  if (list.length) return list;
  // Seed na primeira vez
  await Promise.all(DEFAULT_CATEGORIAS.map((c) => addDoc(collection(db, 'categorias'), c)));
  return cachedCollection<CategoriaCompra>('categorias');
}

export async function addCategoria(c: Omit<CategoriaCompra, 'id'>): Promise<void> {
  await addDoc(collection(db, 'categorias'), c);
}

export async function updateCategoria(id: string, c: Omit<CategoriaCompra, 'id'>): Promise<void> {
  await updateDoc(doc(db, 'categorias', id), c as Record<string, unknown>);
}

// Adiciona as categorias padrão que ainda não existem (compara pelo nome), sem
// mexer nas já cadastradas. Usado pelo botão "Adicionar sugeridas" na config.
export async function addCategoriasSugeridas(): Promise<void> {
  const existentes = await cachedCollection<CategoriaCompra>('categorias');
  const nomes = new Set(existentes.map((c) => c.nome.trim().toLowerCase()));
  const faltantes = DEFAULT_CATEGORIAS.filter((c) => !nomes.has(c.nome.trim().toLowerCase()));
  await Promise.all(faltantes.map((c) => addDoc(collection(db, 'categorias'), c)));
}

export async function deleteCategoria(id: string): Promise<void> {
  await deleteDoc(doc(db, 'categorias', id));
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function addMonths(mes: number, ano: number, n: number): { mes: number; ano: number } {
  const total = ano * 12 + (mes - 1) + n;
  return { mes: (total % 12) + 1, ano: Math.floor(total / 12) };
}

// ─── Compras Parceladas ──────────────────────────────────────────────────────

export async function getCompras(mes: number, ano: number): Promise<CompraParcelada[]> {
  const q = query(collection(db, 'compras'), where('mes', '==', mes), where('ano', '==', ano));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as CompraParcelada));
}

// Listener em tempo real das compras do mês. Como o cache persistente (IndexedDB)
// está ligado, o onSnapshot dispara na hora com a escrita local (otimista) e de
// novo quando o servidor confirma — a lista atualiza sozinha após add/edit/excluir,
// inclusive no mobile e offline, sem precisar recarregar a página. Retorna o unsubscribe.
export function subscribeCompras(
  mes: number,
  ano: number,
  onChange: (compras: CompraParcelada[]) => void,
): () => void {
  const q = query(collection(db, 'compras'), where('mes', '==', mes), where('ano', '==', ano));
  return onSnapshot(
    q,
    (snap) => onChange(snap.docs.map((d) => ({ id: d.id, ...d.data() } as CompraParcelada))),
    (err) => console.error('subscribeCompras:', err),
  );
}

// Grava uma doc por parcela restante, cada uma no mês correto; fixas propagam 24 meses à frente
export async function addCompra(c: Omit<CompraParcelada, 'id'>): Promise<void> {
  if (c.fixa) {
    const grupoId = makeGrupoId();
    await Promise.all([
      addDoc(collection(db, 'compras'), { ...c, grupoId }),
      ...Array.from({ length: 24 }, (_, i) => {
        const { mes, ano } = addMonths(c.mes, c.ano, i + 1);
        return addDoc(collection(db, 'compras'), { ...c, grupoId, mes, ano });
      }),
    ]);
    return;
  }
  const grupoId = makeGrupoId();
  const remaining = c.totalParcelas - c.parcelaAtual + 1;
  await Promise.all(
    Array.from({ length: remaining }, (_, i) => {
      const { mes, ano } = addMonths(c.mes, c.ano, i);
      return addDoc(collection(db, 'compras'), { ...c, grupoId, parcelaAtual: c.parcelaAtual + i, mes, ano });
    }),
  );
}

export async function updateCompra(id: string, c: Omit<CompraParcelada, 'id'>, original?: CompraParcelada): Promise<void> {
  const grupoId = original?.grupoId;
  await setDoc(doc(db, 'compras', id), grupoId ? { ...c, grupoId } : c);
}

// Busca compras "irmãs" em meses posteriores: pelo grupoId (quando existir) e também pelas mesmas
// características (cartão + descrição + fixa), cobrindo compras antigas que perderam o grupoId
// ou cujo grupoId ficou inconsistente entre as parcelas
export async function getComprasFuturasDoGrupo(original: CompraParcelada): Promise<CompraParcelada[]> {
  const currentAbs = original.ano * 12 + original.mes;
  const candidatas = new Map<string, CompraParcelada>();

  if (original.grupoId) {
    const snap = await getDocs(query(collection(db, 'compras'), where('grupoId', '==', original.grupoId)));
    snap.docs.forEach((d) => candidatas.set(d.id, { id: d.id, ...d.data() } as CompraParcelada));
  }

  const snap = await getDocs(query(
    collection(db, 'compras'),
    where('cartaoId', '==', original.cartaoId),
    where('descricao', '==', original.descricao),
  ));
  snap.docs
    .map((d) => ({ id: d.id, ...d.data() } as CompraParcelada))
    .filter((d) => (d.fixa ?? false) === (original.fixa ?? false))
    .forEach((d) => candidatas.set(d.id!, d));

  return Array.from(candidatas.values())
    .filter((d) => d.id !== original.id && (d.ano * 12 + d.mes) > currentAbs);
}

// Atualiza a compra e propaga descrição/valor/tipo/cartão/fixa para os meses futuros relacionados,
// mantendo o mês/ano e a parcela atual de cada um. Compras antigas sem grupoId recebem um novo grupoId.
export async function updateCompraAndFuture(id: string, c: Omit<CompraParcelada, 'id'>, original: CompraParcelada): Promise<void> {
  const futuras = await getComprasFuturasDoGrupo(original);
  const grupoId = original.grupoId ?? makeGrupoId();
  await setDoc(doc(db, 'compras', id), { ...c, grupoId });

  const { mes: _mes, ano: _ano, parcelaAtual: _parcelaAtual, ...resto } = c;
  await Promise.all(
    futuras.map((f) => setDoc(doc(db, 'compras', f.id!), { ...resto, mes: f.mes, ano: f.ano, parcelaAtual: f.parcelaAtual, grupoId }, { merge: true })),
  );
}

// Todas as compras da mesma série, exceto a própria. Com grupoId usa só o grupo
// (preciso); sem grupoId cai na heurística cartão + descrição + fixa (legado).
export async function getComprasDoGrupo(original: CompraParcelada): Promise<CompraParcelada[]> {
  if (original.grupoId) {
    const snap = await getDocs(query(collection(db, 'compras'), where('grupoId', '==', original.grupoId)));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as CompraParcelada)).filter((d) => d.id !== original.id);
  }
  const snap = await getDocs(query(
    collection(db, 'compras'),
    where('cartaoId', '==', original.cartaoId),
    where('descricao', '==', original.descricao),
  ));
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() } as CompraParcelada))
    .filter((d) => d.id !== original.id && (d.fixa ?? false) === (original.fixa ?? false));
}

// Reparcelamento: quando o número de parcelas muda na edição, reconstrói a série.
// - Atualiza a parcela editada (no mês atual) e as passadas com os novos dados da série.
// - Apaga as parcelas futuras antigas e recria de acordo com o novo total.
export async function updateCompraReparcelada(id: string, c: Omit<CompraParcelada, 'id'>, original: CompraParcelada): Promise<void> {
  const grupoId = original.grupoId ?? makeGrupoId();
  const currentAbs = c.ano * 12 + c.mes;
  const doGrupo = await getComprasDoGrupo(original);
  const { mes: _mes, ano: _ano, parcelaAtual: _parcelaAtual, ...serie } = c;

  // parcela editada
  await setDoc(doc(db, 'compras', id), { ...c, grupoId });

  // passadas: atualiza dados da série (mantém mês/parcela); futuras: apaga (serão recriadas)
  await Promise.all(doGrupo.map((d) => {
    const abs = d.ano * 12 + d.mes;
    if (abs > currentAbs) return deleteDoc(doc(db, 'compras', d.id!));
    return setDoc(doc(db, 'compras', d.id!), { ...serie, mes: d.mes, ano: d.ano, parcelaAtual: d.parcelaAtual, grupoId }, { merge: true });
  }));

  // recria as parcelas seguintes conforme o novo total
  const restantes = c.totalParcelas - c.parcelaAtual;
  await Promise.all(Array.from({ length: Math.max(0, restantes) }, (_, i) => {
    const pos = addMonths(c.mes, c.ano, i + 1);
    return addDoc(collection(db, 'compras'), { ...serie, grupoId, parcelaAtual: c.parcelaAtual + i + 1, mes: pos.mes, ano: pos.ano });
  }));
}

// Ativa/desativa fixa: cria 24 cópias ou apaga todas as futuras do mesmo grupoId
export async function toggleCompraFixa(id: string, compra: CompraParcelada, tornarFixa: boolean): Promise<void> {
  const { id: _id, grupoId: _grupoId, ...data } = compra;
  if (tornarFixa) {
    const grupoId = makeGrupoId();
    await Promise.all([
      setDoc(doc(db, 'compras', id), { ...data, fixa: true, grupoId }),
      ...Array.from({ length: 24 }, (_, i) => {
        const { mes, ano } = addMonths(compra.mes, compra.ano, i + 1);
        return addDoc(collection(db, 'compras'), { ...data, fixa: true, grupoId, mes, ano });
      }),
    ]);
  } else {
    await setDoc(doc(db, 'compras', id), { ...data, fixa: false });
    if (compra.grupoId) {
      const snap = await getDocs(query(collection(db, 'compras'), where('grupoId', '==', compra.grupoId)));
      const currentAbs = compra.ano * 12 + compra.mes;
      await Promise.all(
        snap.docs
          .filter((d) => { const x = d.data(); return d.id !== id && (x.ano * 12 + x.mes) > currentAbs; })
          .map((d) => deleteDoc(d.ref)),
      );
    }
  }
}

export async function deleteCompra(id: string): Promise<void> {
  await deleteDoc(doc(db, 'compras', id));
}

// Apaga a compra e todos os meses futuros com o mesmo grupoId
export async function deleteCompraAndFuture(id: string, compra: CompraParcelada): Promise<void> {
  await deleteDoc(doc(db, 'compras', id));
  if (compra.grupoId) {
    const snap = await getDocs(query(collection(db, 'compras'), where('grupoId', '==', compra.grupoId)));
    const currentAbs = compra.ano * 12 + compra.mes;
    await Promise.all(
      snap.docs
        .filter((d) => { const x = d.data(); return d.id !== id && (x.ano * 12 + x.mes) > currentAbs; })
        .map((d) => deleteDoc(d.ref)),
    );
  }
}

export async function getComprasHistorico(): Promise<CompraParcelada[]> {
  return cachedCollection<CompraParcelada>('compras');
}

// ─── Faturas de Cartão ───────────────────────────────────────────────────────

export async function getFaturasCartao(mes: number, ano: number): Promise<FaturaCartao[]> {
  const q = query(collection(db, 'faturas_cartao'), where('mes', '==', mes), where('ano', '==', ano));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as FaturaCartao));
}

export async function getFaturasCartaoHistorico(): Promise<FaturaCartao[]> {
  return cachedCollection<FaturaCartao>('faturas_cartao');
}

export async function setFaturaCartaoStatus(
  cartaoId: string, mes: number, ano: number, status: 'pago' | 'pendente',
): Promise<void> {
  const docId = `${cartaoId}_${String(mes).padStart(2, '0')}_${ano}`;
  // merge para preservar o valorAjustado eventualmente gravado
  await setDoc(doc(db, 'faturas_cartao', docId), { cartaoId, mes, ano, status }, { merge: true });
}

// Ajuste manual do valor da fatura no mês (não altera as compras). null limpa o ajuste.
export async function setFaturaCartaoValor(
  cartaoId: string, mes: number, ano: number, valorAjustado: number | null,
): Promise<void> {
  const docId = `${cartaoId}_${String(mes).padStart(2, '0')}_${ano}`;
  await setDoc(doc(db, 'faturas_cartao', docId), { cartaoId, mes, ano, valorAjustado }, { merge: true });
}

// ─── Categorias de Empresa ───────────────────────────────────────────────────

export async function getCategoriasEmpresa(): Promise<CategoriaEmpresa[]> {
  const list = await cachedCollection<CategoriaEmpresa>('categorias_empresa');
  if (list.length) return list;
  await Promise.all(DEFAULT_CATEGORIAS_EMPRESA.map((c) => addDoc(collection(db, 'categorias_empresa'), c)));
  return cachedCollection<CategoriaEmpresa>('categorias_empresa');
}

export async function addCategoriaEmpresa(c: Omit<CategoriaEmpresa, 'id'>): Promise<void> {
  await addDoc(collection(db, 'categorias_empresa'), c);
}

export async function deleteCategoriaEmpresa(id: string): Promise<void> {
  await deleteDoc(doc(db, 'categorias_empresa', id));
}

// ─── Custos Empresa ──────────────────────────────────────────────────────────

export async function getCustosEmpresa(mes: number, ano: number): Promise<CustoEmpresa[]> {
  const q = query(collection(db, 'custos_empresa'), where('mes', '==', mes), where('ano', '==', ano));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as CustoEmpresa));
}

export async function addCustoEmpresa(c: Omit<CustoEmpresa, 'id'>): Promise<void> {
  const grupoId = makeGrupoId();
  // Fixo: cria o mês atual + 24 meses à frente (recorrente)
  if (c.fixa) {
    await Promise.all([
      addDoc(collection(db, 'custos_empresa'), { ...c, grupoId }),
      ...Array.from({ length: 24 }, (_, i) => {
        const { mes, ano } = addMonths(c.mes, c.ano, i + 1);
        return addDoc(collection(db, 'custos_empresa'), { ...c, grupoId, mes, ano });
      }),
    ]);
    return;
  }
  const remaining = c.totalParcelas - c.parcelaAtual + 1;
  await Promise.all(
    Array.from({ length: remaining }, (_, i) => {
      const { mes, ano } = addMonths(c.mes, c.ano, i);
      return addDoc(collection(db, 'custos_empresa'), { ...c, grupoId, parcelaAtual: c.parcelaAtual + i, mes, ano });
    }),
  );
}

// Ativa/desativa fixo: cria 24 cópias à frente ou apaga todas as futuras do mesmo grupoId
export async function toggleCustoEmpresaFixa(id: string, custo: CustoEmpresa, tornarFixa: boolean): Promise<void> {
  const { id: _id, grupoId: _grupoId, ...data } = custo;
  if (tornarFixa) {
    const grupoId = makeGrupoId();
    await Promise.all([
      setDoc(doc(db, 'custos_empresa', id), { ...data, fixa: true, grupoId }),
      ...Array.from({ length: 24 }, (_, i) => {
        const { mes, ano } = addMonths(custo.mes, custo.ano, i + 1);
        return addDoc(collection(db, 'custos_empresa'), { ...data, fixa: true, grupoId, mes, ano });
      }),
    ]);
  } else {
    await setDoc(doc(db, 'custos_empresa', id), { ...data, fixa: false });
    if (custo.grupoId) {
      const snap = await getDocs(query(collection(db, 'custos_empresa'), where('grupoId', '==', custo.grupoId)));
      const currentAbs = custo.ano * 12 + custo.mes;
      await Promise.all(
        snap.docs
          .filter((d) => { const x = d.data(); return d.id !== id && (x.ano * 12 + x.mes) > currentAbs; })
          .map((d) => deleteDoc(d.ref)),
      );
    }
  }
}

// Edição de custo fixo: atualiza o mês atual e propaga para os meses futuros do grupo,
// mantendo o mês/ano de cada um (recorrência preservada).
export async function updateCustoEmpresaFixa(id: string, c: Omit<CustoEmpresa, 'id'>, original: CustoEmpresa): Promise<void> {
  const grupoId = original.grupoId ?? makeGrupoId();
  await setDoc(doc(db, 'custos_empresa', id), { ...c, grupoId });
  if (original.grupoId) {
    const snap = await getDocs(query(collection(db, 'custos_empresa'), where('grupoId', '==', original.grupoId)));
    const currentAbs = c.ano * 12 + c.mes;
    const { mes: _mes, ano: _ano, parcelaAtual: _parcelaAtual, ...serie } = c;
    await Promise.all(
      snap.docs
        .filter((d) => { const x = d.data(); return d.id !== id && (x.ano * 12 + x.mes) > currentAbs; })
        .map((d) => { const x = d.data(); return setDoc(d.ref, { ...serie, mes: x.mes, ano: x.ano, parcelaAtual: x.parcelaAtual ?? 1, grupoId }, { merge: true }); }),
    );
  }
}

export async function updateCustoEmpresa(id: string, c: Omit<CustoEmpresa, 'id'>): Promise<void> {
  await setDoc(doc(db, 'custos_empresa', id), c);
}

// Todos os custos da mesma série, exceto o próprio. Com grupoId usa só o grupo;
// sem grupoId (legado) cai na heurística categoria + descrição + total de parcelas.
export async function getCustosDoGrupo(original: CustoEmpresa): Promise<CustoEmpresa[]> {
  if (original.grupoId) {
    const snap = await getDocs(query(collection(db, 'custos_empresa'), where('grupoId', '==', original.grupoId)));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as CustoEmpresa)).filter((d) => d.id !== original.id);
  }
  const snap = await getDocs(query(
    collection(db, 'custos_empresa'),
    where('categoriaId', '==', original.categoriaId),
    where('descricao', '==', original.descricao),
  ));
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() } as CustoEmpresa))
    .filter((d) => d.id !== original.id && d.totalParcelas === original.totalParcelas);
}

// Todos os custos futuros da mesma série, exceto o próprio
export async function getCustosFuturosDoGrupo(original: CustoEmpresa): Promise<CustoEmpresa[]> {
  const doGrupo = await getCustosDoGrupo(original);
  const currentAbs = original.ano * 12 + original.mes;
  return doGrupo.filter((d) => (d.ano * 12 + d.mes) > currentAbs);
}

// Atualiza o custo e propaga descrição/valor/categoria para os meses futuros da série,
// mantendo o mês/ano e a parcela de cada um (usado quando o nº de parcelas não muda).
export async function updateCustoEmpresaAndFuture(id: string, c: Omit<CustoEmpresa, 'id'>, original: CustoEmpresa): Promise<void> {
  const futuras = await getCustosFuturosDoGrupo(original);
  const grupoId = original.grupoId ?? makeGrupoId();
  await setDoc(doc(db, 'custos_empresa', id), { ...c, grupoId });

  const { mes: _mes, ano: _ano, parcelaAtual: _parcelaAtual, ...resto } = c;
  await Promise.all(
    futuras.map((f) => setDoc(doc(db, 'custos_empresa', f.id!), { ...resto, mes: f.mes, ano: f.ano, parcelaAtual: f.parcelaAtual, grupoId }, { merge: true })),
  );
}

// Reparcelamento do custo: reconstrói a série na edição (muda nº de parcelas ou propaga
// valor/descrição para os meses seguintes). Mantém as passadas, apaga as futuras antigas
// e recria conforme o novo total.
export async function updateCustoReparcelado(id: string, c: Omit<CustoEmpresa, 'id'>, original: CustoEmpresa): Promise<void> {
  const grupoId = original.grupoId ?? makeGrupoId();
  const currentAbs = c.ano * 12 + c.mes;
  const doGrupo = await getCustosDoGrupo(original);
  const { mes: _mes, ano: _ano, parcelaAtual: _parcelaAtual, ...serie } = c;

  // parcela editada
  await setDoc(doc(db, 'custos_empresa', id), { ...c, grupoId });

  // passadas: atualiza dados da série (mantém mês/parcela); futuras: apaga (serão recriadas)
  await Promise.all(doGrupo.map((d) => {
    const abs = d.ano * 12 + d.mes;
    if (abs > currentAbs) return deleteDoc(doc(db, 'custos_empresa', d.id!));
    return setDoc(doc(db, 'custos_empresa', d.id!), { ...serie, mes: d.mes, ano: d.ano, parcelaAtual: d.parcelaAtual, grupoId }, { merge: true });
  }));

  // recria as parcelas seguintes conforme o novo total
  const restantes = c.totalParcelas - c.parcelaAtual;
  await Promise.all(Array.from({ length: Math.max(0, restantes) }, (_, i) => {
    const pos = addMonths(c.mes, c.ano, i + 1);
    return addDoc(collection(db, 'custos_empresa'), { ...serie, grupoId, parcelaAtual: c.parcelaAtual + i + 1, mes: pos.mes, ano: pos.ano });
  }));
}

export async function deleteCustoEmpresa(id: string): Promise<void> {
  await deleteDoc(doc(db, 'custos_empresa', id));
}

// Apaga o custo e todos os meses futuros da mesma série.
// Séries novas têm grupoId; séries antigas (criadas antes desse campo existir)
// são identificadas por categoria + descrição + valor + total de parcelas.
export async function deleteCustoEmpresaAndFuture(id: string, custo: CustoEmpresa): Promise<void> {
  await deleteDoc(doc(db, 'custos_empresa', id));
  const currentAbs = custo.ano * 12 + custo.mes;

  const snap = custo.grupoId
    ? await getDocs(query(collection(db, 'custos_empresa'), where('grupoId', '==', custo.grupoId)))
    : await getDocs(collection(db, 'custos_empresa'));

  await Promise.all(
    snap.docs
      .filter((d) => {
        if (d.id === id) return false;
        const x = d.data() as CustoEmpresa;
        if ((x.ano * 12 + x.mes) <= currentAbs) return false;
        if (custo.grupoId) return true;
        return x.categoriaId === custo.categoriaId && x.descricao === custo.descricao
          && x.valor === custo.valor && x.totalParcelas === custo.totalParcelas;
      })
      .map((d) => deleteDoc(d.ref)),
  );
}

export async function getCustosEmpresaHistorico(): Promise<CustoEmpresa[]> {
  return cachedCollection<CustoEmpresa>('custos_empresa');
}

// ─── Faturas Empresa ─────────────────────────────────────────────────────────

export async function getFaturasEmpresa(mes: number, ano: number): Promise<FaturaEmpresa[]> {
  const q = query(collection(db, 'faturas_empresa'), where('mes', '==', mes), where('ano', '==', ano));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as FaturaEmpresa));
}

export async function setFaturaEmpresaStatus(
  categoriaId: string, mes: number, ano: number, status: 'pago' | 'pendente',
): Promise<void> {
  const docId = `${categoriaId}_${String(mes).padStart(2, '0')}_${ano}`;
  await setDoc(doc(db, 'faturas_empresa', docId), { categoriaId, mes, ano, status });
}

// ─── Metas do Ano ────────────────────────────────────────────────────────────

export async function getMetas(ano: number): Promise<Meta[]> {
  const q = query(collection(db, 'metas'), where('ano', '==', ano));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Meta));
}

export async function addMeta(m: Omit<Meta, 'id'>): Promise<void> {
  await addDoc(collection(db, 'metas'), m);
}

export async function updateMeta(id: string, m: Omit<Meta, 'id'>): Promise<void> {
  await setDoc(doc(db, 'metas', id), m);
}

export async function deleteMeta(id: string): Promise<void> {
  await deleteDoc(doc(db, 'metas', id));
}

// ─── Notas do Mês ────────────────────────────────────────────────────────────

function notaDocId(mes: number, ano: number): string {
  return `${ano}_${String(mes).padStart(2, '0')}`;
}

export async function getNotaMes(mes: number, ano: number): Promise<NotaMes | null> {
  const snap = await getDoc(doc(db, 'notas_mes', notaDocId(mes, ano)));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as NotaMes;
}

export async function saveNotaMes(mes: number, ano: number, texto: string): Promise<void> {
  await setDoc(doc(db, 'notas_mes', notaDocId(mes, ano)), { mes, ano, texto, updatedAt: Date.now() });
}

// ─── Status geral do mês ─────────────────────────────────────────────────────

// True quando todas as pendências do mês estão pagas: contas + faturas de cartão
// (só cartões com compras) + faturas da empresa (só categorias com custos).
// Mês sem nenhuma pendência retorna false (não há o que adiantar). Mesmo critério
// usado na aba Contas do Mês.
export async function getMesTotalmentePago(mes: number, ano: number): Promise<boolean> {
  const [contas, compras, faturasCartao, cartoes, custos, faturasEmpresa, catsEmpresa] =
    await Promise.all([
      getContas(mes, ano),
      getCompras(mes, ano),
      getFaturasCartao(mes, ano),
      getCartoes(),
      getCustosEmpresa(mes, ano),
      getFaturasEmpresa(mes, ano),
      getCategoriasEmpresa(),
    ]);

  let temPendencia = false; // pelo menos um item a pagar no mês
  let tudoPago = true;

  // Contas do mês
  for (const c of contas) {
    temPendencia = true;
    if (c.status !== 'pago') tudoPago = false;
  }

  // Faturas de cartão — só contam cartões com compras no mês
  for (const cartao of cartoes) {
    const total = compras
      .filter((p) => p.cartaoId === cartao.id)
      .reduce((s, p) => s + p.valorParcela, 0);
    if (total === 0) continue;
    temPendencia = true;
    const fatura = faturasCartao.find((f) => f.cartaoId === cartao.id);
    if ((fatura?.status ?? 'pendente') !== 'pago') tudoPago = false;
  }

  // Faturas da empresa — só contam categorias com custos no mês
  for (const cat of catsEmpresa) {
    const total = custos
      .filter((c) => c.categoriaId === cat.id)
      .reduce((s, c) => s + c.valorParcela, 0);
    if (total === 0) continue;
    temPendencia = true;
    const fatura = faturasEmpresa.find((f) => f.categoriaId === cat.id);
    if ((fatura?.status ?? 'pendente') !== 'pago') tudoPago = false;
  }

  return temPendencia && tudoPago;
}
