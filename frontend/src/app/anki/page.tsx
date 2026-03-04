'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import Sidebar from '@/components/layout/Sidebar';
import apiClient from '@/lib/api';
import { Plus, CreditCard, Download, CheckCircle, XCircle, Upload, Trash2 } from 'lucide-react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import AnkiConnectStatus from '@/components/anki/AnkiConnectStatus';
import PushToAnkiModal from '@/components/anki/PushToAnkiModal';
import type { AnkiExport } from '@inicet/shared/types';

function formatExportDate(value: unknown): string {
  if (value instanceof Date) {
    return value.toLocaleDateString();
  }

  if (typeof value === 'string' || typeof value === 'number') {
    return new Date(value).toLocaleDateString();
  }

  if (value && typeof value === 'object' && '_seconds' in value) {
    return new Date((value as { _seconds: number })._seconds * 1000).toLocaleDateString();
  }

  return 'Unknown date';
}

export default function AnkiPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [exports, setExports] = useState<AnkiExport[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [ankiConnected, setAnkiConnected] = useState(false);
  const [pushModalOpen, setPushModalOpen] = useState(false);
  const [selectedExport, setSelectedExport] = useState<AnkiExport | null>(null);

  useEffect(() => {
    if (!loading && !user) {
      router.push('/login');
    }
  }, [user, loading, router]);

  useEffect(() => {
    if (user) {
      loadExports();
    }
  }, [user]);

  async function loadExports() {
    setIsLoading(true);
    try {
      const res = await apiClient.getAnkiExports();
      if (res.success && res.data) {
        setExports(res.data);
      }
    } catch (error) {
      console.error('Failed to load exports:', error);
    } finally {
      setIsLoading(false);
    }
  }

  async function downloadExport(id: string) {
    try {
      const token = await user?.getIdToken();
      const url = `${process.env.NEXT_PUBLIC_API_URL}/api/anki/exports/${id}/download`;

      // Fetch with auth header
      const response = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Download failed');
      }

      // Get filename from Content-Disposition header or use default
      const contentDisposition = response.headers.get('Content-Disposition');
      let filename = `anki_export_${new Date().toISOString().split('T')[0]}.csv`;
      if (contentDisposition) {
        const match = contentDisposition.match(/filename="(.+)"/);
        if (match) {
          filename = match[1];
        }
      }

      // Create blob and download
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);

      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      link.style.visibility = 'hidden';
      link.style.position = 'absolute';
      link.style.left = '-9999px';

      document.body.appendChild(link);
      link.click();

      setTimeout(() => {
        document.body.removeChild(link);
        URL.revokeObjectURL(blobUrl);
      }, 100);

      toast.success('Download started');
      loadExports(); // Refresh to update download count
    } catch (error) {
      console.error('Download failed:', error);
      toast.error('Failed to download export');
    }
  }

  function openPushModal(exp: AnkiExport) {
    setSelectedExport(exp);
    setPushModalOpen(true);
  }

  async function deleteExport(exp: AnkiExport) {
    if (!confirm(`Delete export for "${exp.topicName}"? This cannot be undone.`)) {
      return;
    }

    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/anki/exports/${exp.id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${await user?.getIdToken()}`,
        },
      });

      if (res.ok) {
        toast.success('Export deleted');
        loadExports();
      } else {
        toast.error('Failed to delete export');
      }
    } catch (error) {
      toast.error('Failed to delete export');
    }
  }

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-50">
        <div className="animate-pulse">Loading...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface-50 flex">
      <Sidebar />

      <main className="flex-1 p-6 lg:p-8 overflow-auto">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold text-surface-900">Anki Exports</h1>
            <p className="text-surface-500 mt-1">
              Generate and manage your Anki flashcard exports
            </p>
          </div>
          <div className="flex items-center gap-3">
            <AnkiConnectStatus
              compact
              onConnectionChange={setAnkiConnected}
            />
            <Link
              href="/anki/generate"
              className="btn-primary btn-md inline-flex items-center gap-2"
            >
              <Plus size={18} />
              Generate Cards
            </Link>
          </div>
        </div>

        {/* Bulk Actions */}
        {exports.length > 0 && (
          <div className="flex justify-end mb-4">
            <button
              onClick={async () => {
                if (!confirm(`Delete ALL ${exports.length} exports? This cannot be undone.`)) {
                  return;
                }
                try {
                  const token = await user?.getIdToken();
                  for (const exp of exports) {
                    await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/anki/exports/${exp.id}`, {
                      method: 'DELETE',
                      headers: { 'Authorization': `Bearer ${token}` },
                    });
                  }
                  toast.success('All exports deleted');
                  loadExports();
                } catch (error) {
                  toast.error('Failed to delete some exports');
                  loadExports();
                }
              }}
              className="btn-ghost btn-sm text-danger-600 hover:bg-danger-50 inline-flex items-center gap-1"
            >
              <Trash2 size={14} />
              Delete All Exports
            </button>
          </div>
        )}

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <div className="card p-4">
            <p className="text-2xl font-bold text-surface-900">{exports.length}</p>
            <p className="text-sm text-surface-500">Total Exports</p>
          </div>
          <div className="card p-4">
            <p className="text-2xl font-bold text-surface-900">
              {exports.reduce((sum, e) => sum + e.cardCount, 0)}
            </p>
            <p className="text-sm text-surface-500">Total Cards</p>
          </div>
          <div className="card p-4">
            <p className="text-2xl font-bold text-surface-900">
              {exports.filter(e => e.isValid).length}
            </p>
            <p className="text-sm text-surface-500">Valid Exports</p>
          </div>
        </div>

        {/* Exports List */}
        <div className="card">
          <div className="p-4 border-b border-surface-200">
            <h2 className="font-semibold text-surface-900">Export History</h2>
          </div>

          {isLoading ? (
            <div className="p-8 text-center">
              <div className="animate-pulse">Loading exports...</div>
            </div>
          ) : exports.length === 0 ? (
            <div className="p-8 text-center">
              <CreditCard size={48} className="mx-auto text-surface-300 mb-4" />
              <p className="text-surface-500">No exports yet</p>
              <Link
                href="/anki/generate"
                className="btn-primary btn-md mt-4 inline-flex items-center gap-2"
              >
                <Plus size={18} />
                Generate your first cards
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-surface-200">
              {exports.map((exp) => (
                <div
                  key={exp.id}
                  className="p-4 hover:bg-surface-50 transition-colors flex items-center justify-between"
                >
                  <div className="flex items-center gap-4">
                    <div className={clsx(
                      'w-10 h-10 rounded-lg flex items-center justify-center',
                      exp.isValid ? 'bg-accent-100' : 'bg-danger-100'
                    )}>
                      {exp.isValid ? (
                        <CheckCircle className="text-accent-600" size={20} />
                      ) : (
                        <XCircle className="text-danger-600" size={20} />
                      )}
                    </div>
                    <div>
                      <Link
                        href={`/topics/${exp.topicId}`}
                        className="font-medium text-surface-900 hover:text-primary-600"
                      >
                        {exp.topicName}
                      </Link>
                      <div className="flex items-center gap-3 text-sm text-surface-500 mt-0.5">
                        <span>{exp.cardCount} cards</span>
                        <span className="badge-neutral text-xs">{exp.sourceType}</span>
                        <span>
                          {formatExportDate(exp.createdAt)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-sm text-surface-500 mr-2">
                      {exp.downloadCount} downloads
                    </span>
                    {ankiConnected && (
                      <button
                        onClick={() => openPushModal(exp)}
                        className="btn-primary btn-sm inline-flex items-center gap-1"
                        title="Push directly to Anki"
                      >
                        <Upload size={14} />
                        Push
                      </button>
                    )}
                    <button
                      onClick={() => downloadExport(exp.id)}
                      className="btn-secondary btn-sm inline-flex items-center gap-1"
                    >
                      <Download size={14} />
                      CSV
                    </button>
                    <button
                      onClick={() => deleteExport(exp)}
                      className="btn-ghost btn-sm text-danger-600 hover:bg-danger-50"
                      title="Delete export"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Push to Anki Modal */}
        {selectedExport && (
          <PushToAnkiModal
            isOpen={pushModalOpen}
            onClose={() => {
              setPushModalOpen(false);
              setSelectedExport(null);
            }}
            exportId={selectedExport.id}
            topicName={selectedExport.topicName}
            cardCount={selectedExport.cardCount}
            onSuccess={() => {
              toast.success('Cards pushed to Anki successfully!');
            }}
          />
        )}
      </main>
    </div>
  );
}
