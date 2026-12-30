import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, ExternalLink, FileText, Search, Upload, X } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { getErrorMessage } from '@/lib/axios.ts';
import { TableSkeleton } from '@/components/ui/Skeleton.tsx';
import PageHeader from './shared/PageHeader';
import PaginationBar from './shared/Pagination';
import { Panel, PanelEmpty } from './shared/Panel';
import StatusPill from './shared/StatusPill';
import { formatStamp } from './shared/format';
import { usePaginationTransition } from '@/hooks/usePaginationTransition';
import type { Pagination } from '@/types/index.ts';

type CacStatus =
  | 'pending_payment'
  | 'awaiting_details'
  | 'submitted'
  | 'queried'
  | 'approved'
  | 'rejected';

type CacDecision = 'approve' | 'query' | 'reject';

interface AdminCacDocMeta {
  key: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
}

interface AdminCacApplicationRow {
  id: string;
  userId: string;
  proposedName: string;
  alternateName?: string | null;
  natureOfBusiness?: string | null;
  status: CacStatus;
  avCode?: string | null;
  bnNumber?: string | null;
  feeAmount: number;
  paymentStatus: string;
  dossierEmailStatus?: string | null;
  queryReason?: string | null;
  responseMessage?: string | null;
  certificateKey?: string | null;
  businessInfo?: {
    email: string;
    phone: string;
    address: string;
    city: string;
    state: string;
    commencementDate: string;
  } | null;
  proprietors?: Array<{
    fullName: string;
    formerNames?: string;
    nationality: string;
    dateOfBirth: string;
    sex: string;
    email: string;
    phone: string;
    address: string;
    city: string;
    state: string;
    occupation: string;
    idType: string;
    idNumberLast4: string;
  }> | null;
  documents?: {
    idDocument?: AdminCacDocMeta | null;
    passportPhoto?: AdminCacDocMeta | null;
    signature?: AdminCacDocMeta | null;
  } | null;
  documentUrls?: {
    idDocument: string | null;
    passportPhoto: string | null;
    signature: string | null;
    certificate: string | null;
  };
  timeline?: Array<{
    status: CacStatus;
    title: string;
    detail: string;
    timestamp: string;
    actor: string;
  }>;
  user?: {
    id: string;
    email: string;
    fullName: string | null;
  } | null;
  submittedAt?: string | null;
  approvedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

const STATUS_OPTIONS: Array<{ value: '' | CacStatus; label: string }> = [
  { value: '', label: 'All statuses' },
  { value: 'submitted', label: 'Submitted (In Review)' },
  { value: 'queried', label: 'Queried' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'awaiting_details', label: 'Awaiting Details' },
  { value: 'pending_payment', label: 'Pending Payment' },
];

function statusTone(status: CacStatus) {
  if (status === 'approved') return 'success' as const;
  if (status === 'queried' || status === 'rejected') return 'danger' as const;
  if (status === 'submitted') return 'info' as const;
  if (status === 'awaiting_details') return 'warning' as const;
  return 'neutral' as const;
}

function statusLabel(status: CacStatus) {
  switch (status) {
    case 'submitted':
      return 'Submitted';
    case 'queried':
      return 'Queried';
    case 'approved':
      return 'Approved';
    case 'rejected':
      return 'Rejected';
    case 'awaiting_details':
      return 'Awaiting details';
    case 'pending_payment':
      return 'Pending payment';
    default:
      return status;
  }
}

export default function AdminCacFilings() {
  const { id: routeId } = useParams<{ id?: string }>();
  const [rows, setRows] = useState<AdminCacApplicationRow[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<'' | CacStatus>('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const { isPageLoading, pendingPage, start, finish } = usePaginationTransition();

  const [selected, setSelected] = useState<AdminCacApplicationRow | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [decision, setDecision] = useState<CacDecision>('approve');
  const [message, setMessage] = useState('');
  const [bnNumber, setBnNumber] = useState('');
  const [certificateFile, setCertificateFile] = useState<File | null>(null);
  const [submittingDecision, setSubmittingDecision] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const drawerBodyRef = useRef<HTMLDivElement | null>(null);
  const decisionFormRef = useRef<HTMLFormElement | null>(null);
  const decisionTouchedRef = useRef(false);

  // Switching decision tabs changes form height. Only re-scroll when the form
  // top has gone above the viewport — never yank the view upward while the
  // form (and its upload control) is already in sight.
  useLayoutEffect(() => {
    const body = drawerBodyRef.current;
    const form = decisionFormRef.current;
    if (!decisionTouchedRef.current || !body || !form) return;
    const formTop = form.offsetTop - body.offsetTop;
    if (formTop < body.scrollTop) {
      body.scrollTop = Math.max(0, formTop - 12);
    }
  }, [decision]);

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const fetchList = async (opts?: { silent?: boolean }) => {
    if (!opts?.silent && hasLoadedOnce) start(page);
    try {
      const params: Record<string, unknown> = { page, limit: 20 };
      if (status) params.status = status;
      if (search) params.search = search;
      const res = await api.get('/admin/cac/applications', { params });
      setRows(res.data.data ?? []);
      setPagination(res.data.pagination ?? null);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to load CAC filings'));
    } finally {
      finish();
      setHasLoadedOnce(true);
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (hasLoadedOnce) start(page);
      try {
        const params: Record<string, unknown> = { page, limit: 20 };
        if (status) params.status = status;
        if (search) params.search = search;
        const res = await api.get('/admin/cac/applications', { params });
        if (cancelled) return;
        setRows(res.data.data ?? []);
        setPagination(res.data.pagination ?? null);
      } catch (err: unknown) {
        if (cancelled) return;
        toast.error(getErrorMessage(err, 'Failed to load CAC filings'));
      } finally {
        if (!cancelled) {
          finish();
          setHasLoadedOnce(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, status, search]);

  const openDetailById = async (appId: string, fallbackRow?: AdminCacApplicationRow) => {
    if (fallbackRow) setSelected(fallbackRow);
    decisionTouchedRef.current = false;
    if (drawerBodyRef.current) drawerBodyRef.current.scrollTop = 0;
    setDecision('approve');
    setMessage('');
    setBnNumber(fallbackRow?.bnNumber ?? '');
    setCertificateFile(null);
    setActionError(null);
    setDetailLoading(true);
    try {
      const res = await api.get(`/admin/cac/applications/${appId}`);
      const detail = (res.data.data ?? fallbackRow) as AdminCacApplicationRow;
      setSelected(detail);
      setBnNumber(detail.bnNumber ?? '');
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to load CAC filing details'));
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    if (!routeId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await api.get(`/admin/cac/applications/${routeId}`);
        if (cancelled) return;
        const detail = res.data.data as AdminCacApplicationRow;
        setSelected(detail);
        setBnNumber(detail.bnNumber ?? '');
        setDecision('approve');
        setMessage('');
        setCertificateFile(null);
        setActionError(null);
      } catch (err: unknown) {
        if (!cancelled) {
          toast.error(getErrorMessage(err, 'Failed to load CAC filing details'));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [routeId]);

  const closeDetail = () => {
    setSelected(null);
    setMessage('');
    setBnNumber('');
    setCertificateFile(null);
    setActionError(null);
    setSubmittingDecision(false);
  };

  const openDocument = async (
    docKind: 'idDocument' | 'passportPhoto' | 'signature' | 'certificate',
    signedUrl?: string | null,
  ) => {
    if (!selected) return;
    if (signedUrl && (signedUrl.startsWith('https://') || signedUrl.startsWith('http://'))) {
      window.open(signedUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    try {
      const res = await api.get(`/admin/cac/applications/${selected.id}/documents/${docKind}`, {
        responseType: 'blob',
      });
      const blob = new Blob([res.data], {
        type: String(res.headers['content-type'] || 'application/pdf'),
      });
      const blobUrl = URL.createObjectURL(blob);
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to open document'));
    }
  };

  const handleSubmitDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setActionError(null);

    if (message.trim().length < 3) {
      setActionError('Enter a clear decision message (at least 3 characters) for the applicant.');
      return;
    }

    setSubmittingDecision(true);
    try {
      let res;
      if (decision === 'approve' && certificateFile) {
        const formData = new FormData();
        formData.append('decision', decision);
        formData.append('message', message.trim());
        if (bnNumber.trim()) formData.append('bnNumber', bnNumber.trim());
        formData.append('certificateFile', certificateFile);
        res = await api.post(`/admin/cac/applications/${selected.id}/decision`, formData);
      } else {
        res = await api.post(`/admin/cac/applications/${selected.id}/decision`, {
          decision,
          message: message.trim(),
          ...(decision === 'approve' && bnNumber.trim() ? { bnNumber: bnNumber.trim() } : {}),
        });
      }

      const updated = res.data.data as AdminCacApplicationRow;
      setSelected(updated);
      setMessage('');
      setCertificateFile(null);
      toast.success(res.data.message || 'CAC decision recorded');
      await fetchList({ silent: true });
    } catch (err: unknown) {
      const msg = getErrorMessage(err, 'Failed to record decision');
      setActionError(msg);
      toast.error(msg);
    } finally {
      setSubmittingDecision(false);
    }
  };

  const canDecide = selected?.status === 'submitted' || selected?.status === 'queried';
  const proprietor = selected?.proprietors?.[0];

  return (
    <div className="space-y-4">
      <PageHeader
        title="CAC Registration"
        hint="Review submitted Business Name dossiers, verify documents, and issue Approve / Query / Reject decisions."
      />

      <Panel className="p-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search name, AV/BN code, applicant..."
                aria-label="Search CAC filings"
                className="w-full rounded-md border border-hairline bg-panel py-2 pl-9 pr-3 text-sm text-ink focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
              />
            </div>

            <select
              aria-label="Filter by status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as '' | CacStatus);
                setPage(1);
              }}
              className="w-full rounded-md border border-hairline bg-panel px-3 py-2 text-sm text-ink focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 sm:w-56"
            >
              {STATUS_OPTIONS.map((o) => (
                <option key={o.value || 'all'} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => void fetchList({ silent: true })}
            className="inline-flex items-center justify-center rounded-md border border-hairline bg-panel px-3 py-2 text-sm font-medium text-ink hover:bg-panel-subtle"
          >
            Refresh
          </button>
        </div>
      </Panel>

      <Panel>
        {!hasLoadedOnce ? (
          <TableSkeleton rows={6} columns={5} />
        ) : rows.length === 0 ? (
          <PanelEmpty
            icon={FileText}
            title="No CAC filings found"
            hint="No Business Name applications match the active filter."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-hairline text-sm">
              <thead className="bg-panel-subtle/60">
                <tr>
                  <th className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-subtle">
                    Proposed Name
                  </th>
                  <th className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-subtle">
                    User
                  </th>
                  <th className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-subtle">
                    Status
                  </th>
                  <th className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-subtle">
                    AV / BN Code
                  </th>
                  <th className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-subtle">
                    Date
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline bg-panel">
                {rows.map((row) => (
                  <tr
                    key={row.id}
                    data-testid={`admin-cac-row-${row.id}`}
                    className="cursor-pointer hover:bg-panel-subtle/40"
                    onClick={() => void openDetailById(row.id, row)}
                  >
                    <td className="px-4 py-3">
                      <div className="font-medium text-ink">{row.proposedName}</div>
                      <div className="mt-0.5 text-xs text-ink-subtle">
                        {row.natureOfBusiness || 'Business Name'}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-ink-muted">
                      <div>{row.user?.fullName || row.user?.email || row.userId}</div>
                      {row.user?.fullName && row.user?.email ? (
                        <div className="text-xs text-ink-subtle">{row.user.email}</div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <StatusPill tone={statusTone(row.status)}>
                        {statusLabel(row.status)}
                      </StatusPill>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-ink-muted">
                      {row.bnNumber || row.avCode || '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-ink-muted">
                      {formatStamp(row.submittedAt || row.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {pagination ? (
          <div className="border-t border-hairline px-4 py-3">
            <PaginationBar
              pagination={{
                page,
                totalPages: pagination.totalPages,
                total: pagination.total,
                hasPrev: page > 1,
                hasNext: page < pagination.totalPages,
              }}
              noun="filings"
              isLoading={isPageLoading}
              pendingPage={pendingPage}
              onPageChange={setPage}
            />
          </div>
        ) : null}
      </Panel>

      {selected ? (
        <div
          className="fixed inset-0 z-[9999] flex h-screen w-screen items-center justify-end overflow-hidden bg-slate-950/60 backdrop-blur-xs"
          onClick={closeDetail}
          role="dialog"
          aria-modal="true"
          data-testid="admin-cac-detail-drawer"
        >
          <div
            className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-hairline bg-panel shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-hairline bg-panel-subtle/40 px-5 py-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill tone={statusTone(selected.status)}>
                    {statusLabel(selected.status)}
                  </StatusPill>
                  {selected.avCode ? (
                    <span className="rounded bg-panel-subtle px-2 py-0.5 font-mono text-xs text-ink-muted">
                      {selected.avCode}
                    </span>
                  ) : null}
                  {selected.bnNumber ? (
                    <span className="rounded bg-emerald-50 px-2 py-0.5 font-mono text-xs font-medium text-emerald-800">
                      {selected.bnNumber}
                    </span>
                  ) : null}
                </div>
                <h2 className="mt-2 text-lg font-semibold text-ink">{selected.proposedName}</h2>
                <p className="mt-1 text-xs text-ink-subtle">
                  Applicant: {selected.user?.fullName || selected.user?.email || selected.userId}
                  {selected.alternateName ? ` · Alt: ${selected.alternateName}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={closeDetail}
                aria-label="Close"
                className="rounded p-1.5 text-ink-subtle hover:bg-panel-subtle hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div
              ref={drawerBodyRef}
              className="flex-1 space-y-5 overflow-y-auto px-5 py-4 [overflow-anchor:none]"
            >
              {detailLoading ? (
                <div className="text-sm text-ink-subtle">Loading full dossier…</div>
              ) : (
                <>
                  {selected.responseMessage ? (
                    <section className="rounded-md border border-hairline bg-panel-subtle/40 px-4 py-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-subtle">
                        Latest Admin / Specialist Message
                      </p>
                      <p className="mt-1 whitespace-pre-line text-sm text-ink">
                        {selected.responseMessage}
                      </p>
                    </section>
                  ) : null}

                  <section className="rounded-md border border-hairline bg-panel p-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-subtle">
                      Business Particulars
                    </h3>
                    {selected.businessInfo ? (
                      <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
                        <div>
                          <dt className="text-xs text-ink-subtle">Email</dt>
                          <dd className="font-medium text-ink">{selected.businessInfo.email}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-ink-subtle">Phone</dt>
                          <dd className="font-medium text-ink">{selected.businessInfo.phone}</dd>
                        </div>
                        <div className="sm:col-span-2">
                          <dt className="text-xs text-ink-subtle">Street Address</dt>
                          <dd className="font-medium text-ink">
                            {selected.businessInfo.address}, {selected.businessInfo.city},{' '}
                            {selected.businessInfo.state}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-ink-subtle">Commencement Date</dt>
                          <dd className="font-medium text-ink">
                            {selected.businessInfo.commencementDate}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-ink-subtle">Dossier Email Status</dt>
                          <dd className="font-medium text-ink">
                            {selected.dossierEmailStatus || '—'}
                          </dd>
                        </div>
                      </dl>
                    ) : (
                      <p className="mt-2 text-xs text-ink-subtle">Not provided yet.</p>
                    )}
                  </section>

                  <section className="rounded-md border border-hairline bg-panel p-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-subtle">
                      Proprietor KYC
                    </h3>
                    {proprietor ? (
                      <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
                        <div>
                          <dt className="text-xs text-ink-subtle">Full Legal Name</dt>
                          <dd className="font-medium text-ink">{proprietor.fullName}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-ink-subtle">Date of Birth / Sex</dt>
                          <dd className="font-medium text-ink">
                            {proprietor.dateOfBirth} · {proprietor.sex}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-ink-subtle">Phone / Email</dt>
                          <dd className="font-medium text-ink">
                            {proprietor.phone} · {proprietor.email}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-ink-subtle">Government ID</dt>
                          <dd className="font-medium text-ink">
                            {proprietor.idType} (
                            {proprietor.idType === 'nin_slip' || proprietor.idNumberLast4.length > 4
                              ? proprietor.idNumberLast4
                              : `****${proprietor.idNumberLast4}`}
                            )
                          </dd>
                        </div>
                        <div className="sm:col-span-2">
                          <dt className="text-xs text-ink-subtle">Residential Address</dt>
                          <dd className="font-medium text-ink">
                            {proprietor.address}, {proprietor.city}, {proprietor.state}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-ink-subtle">Occupation</dt>
                          <dd className="font-medium text-ink">{proprietor.occupation}</dd>
                        </div>
                      </dl>
                    ) : (
                      <p className="mt-2 text-xs text-ink-subtle">Not provided yet.</p>
                    )}
                  </section>

                  <section className="rounded-md border border-hairline bg-panel p-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-subtle">
                      KYC Documents
                    </h3>
                    <div className="mt-3 space-y-2">
                      {(
                        [
                          { kind: 'idDocument', label: 'Government ID' },
                          { kind: 'passportPhoto', label: 'Passport Photo' },
                          { kind: 'signature', label: 'Specimen Signature' },
                        ] as const
                      ).map((slot) => {
                        const doc = selected.documents?.[slot.kind];
                        const signedUrl = selected.documentUrls?.[slot.kind];
                        return (
                          <div
                            key={slot.kind}
                            className="flex items-center justify-between rounded border border-hairline px-3 py-2 text-xs"
                          >
                            <div>
                              <span className="font-medium text-ink">{slot.label}</span>
                              <span className="ml-2 text-ink-subtle">
                                {doc ? doc.filename : 'Missing'}
                              </span>
                            </div>
                            {doc ? (
                              <button
                                type="button"
                                onClick={() => void openDocument(slot.kind, signedUrl)}
                                className="inline-flex items-center gap-1 font-medium text-primary-600 hover:underline"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                Open
                              </button>
                            ) : null}
                          </div>
                        );
                      })}
                      {selected.status === 'approved' ? (
                        <div className="flex items-center justify-between rounded border border-emerald-200 bg-emerald-50/50 px-3 py-2 text-xs">
                          <span className="font-medium text-emerald-900">
                            Issued Certificate ({selected.bnNumber || 'Certificate'})
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void openDocument('certificate', selected.documentUrls?.certificate)
                            }
                            className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            View Certificate
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </section>

                  {canDecide ? (
                    <form
                      ref={decisionFormRef}
                      onSubmit={handleSubmitDecision}
                      data-testid="admin-cac-decision-form"
                      className="space-y-4 rounded-md border border-hairline bg-panel-subtle/30 p-4"
                    >
                      <div>
                        <h3 className="text-sm font-semibold text-ink">Record Specialist Decision</h3>
                        <p className="mt-0.5 text-xs text-ink-subtle">
                          Only filings in Submitted or Queried status can be decided.
                        </p>
                      </div>

                      {actionError ? (
                        <div
                          role="alert"
                          className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                        >
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                          <span>{actionError}</span>
                        </div>
                      ) : null}

                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            { value: 'approve', label: 'Approve' },
                            { value: 'query', label: 'Query' },
                            { value: 'reject', label: 'Reject' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            data-testid={`cac-decision-tab-${opt.value}`}
                            onClick={() => {
                              decisionTouchedRef.current = true;
                              setDecision(opt.value);
                            }}
                            className={`rounded-md border px-3 py-2 text-xs font-semibold transition-colors ${
                              decision === opt.value
                                ? opt.value === 'approve'
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : opt.value === 'query'
                                    ? 'border-amber-600 bg-amber-600 text-white'
                                    : 'border-red-600 bg-red-600 text-white'
                                : 'border-hairline bg-panel text-ink hover:bg-panel-subtle'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      {decision === 'approve' ? (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor="admin-cac-bn"
                              className="block text-xs font-medium text-ink"
                            >
                              CAC BN Number (optional)
                            </label>
                            <input
                              id="admin-cac-bn"
                              type="text"
                              value={bnNumber}
                              onChange={(e) => setBnNumber(e.target.value)}
                              placeholder="e.g. BN-7842109"
                              className="mt-1 w-full rounded-md border border-hairline bg-panel px-3 py-2 text-sm text-ink focus:border-primary-500 focus:outline-none"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor="admin-cac-cert"
                              className="block text-xs font-medium text-ink"
                            >
                              Certificate PDF / Scan (optional)
                            </label>
                            <label
                              htmlFor="admin-cac-cert"
                              className="mt-1 flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-hairline bg-panel px-3 py-2 text-xs text-ink-muted hover:border-primary-500"
                            >
                              <Upload className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">
                                {certificateFile ? certificateFile.name : 'Choose PDF or PNG/JPG'}
                              </span>
                              <input
                                id="admin-cac-cert"
                                type="file"
                                accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
                                onChange={(e) => setCertificateFile(e.target.files?.[0] ?? null)}
                                className="sr-only"
                              />
                            </label>
                          </div>
                        </div>
                      ) : null}

                      <div>
                        <label
                          htmlFor="admin-cac-message"
                          className="block text-xs font-medium text-ink"
                        >
                          Decision Message (sent to user inbox & email)
                        </label>
                        <textarea
                          id="admin-cac-message"
                          required
                          rows={3}
                          value={message}
                          onChange={(e) => setMessage(e.target.value)}
                          placeholder={
                            decision === 'approve'
                              ? 'Your Business Name registration is approved and your certificate is attached.'
                              : decision === 'query'
                                ? 'Describe the exact item to fix (e.g. Upload a clearer Government ID or add a suite number).'
                                : 'Provide the plain-language reason the filing was declined.'
                          }
                          className="mt-1 w-full rounded-md border border-hairline bg-panel px-3 py-2 text-sm text-ink focus:border-primary-500 focus:outline-none"
                        />
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={submittingDecision}
                          data-testid="admin-cac-submit-decision"
                          className="inline-flex items-center gap-2 rounded-md bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>
                            {submittingDecision
                              ? 'Recording Decision...'
                              : decision === 'approve'
                                ? 'Approve & Issue'
                                : decision === 'query'
                                  ? 'Send Query to Applicant'
                                  : 'Decline Filing'}
                          </span>
                        </button>
                      </div>
                    </form>
                  ) : (
                    <section className="rounded-md border border-hairline bg-panel-subtle/40 px-4 py-3 text-xs text-ink-muted">
                      This filing is in status <strong>{statusLabel(selected.status)}</strong> and
                      cannot accept a new admin decision.
                    </section>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
