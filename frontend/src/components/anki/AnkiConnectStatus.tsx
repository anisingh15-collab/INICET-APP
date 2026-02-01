'use client';

import { useState, useEffect } from 'react';
import { ankiConnect } from '@/lib/ankiConnect';
import { Wifi, WifiOff, RefreshCw, ExternalLink, CheckCircle, AlertCircle } from 'lucide-react';
import clsx from 'clsx';

interface AnkiConnectStatusProps {
  onConnectionChange?: (connected: boolean) => void;
  compact?: boolean;
}

interface ConnectionState {
  connected: boolean;
  version: number | null;
  checking: boolean;
  error?: string;
}

export default function AnkiConnectStatus({ onConnectionChange, compact = false }: AnkiConnectStatusProps) {
  const [status, setStatus] = useState<ConnectionState>({
    connected: false,
    version: null,
    checking: true,
  });

  async function checkConnection() {
    setStatus(prev => ({ ...prev, checking: true, error: undefined }));
    try {
      const isConnected = await ankiConnect.ping();

      if (isConnected) {
        const version = await ankiConnect.getVersion();
        setStatus({
          connected: true,
          version,
          checking: false,
        });
        onConnectionChange?.(true);
      } else {
        setStatus({
          connected: false,
          version: null,
          checking: false,
          error: 'AnkiConnect not responding',
        });
        onConnectionChange?.(false);
      }
    } catch (error) {
      setStatus({
        connected: false,
        version: null,
        checking: false,
        error: error instanceof Error ? error.message : 'Failed to connect',
      });
      onConnectionChange?.(false);
    }
  }

  useEffect(() => {
    checkConnection();
    // Check connection periodically
    const interval = setInterval(checkConnection, 30000);
    return () => clearInterval(interval);
  }, []);

  if (compact) {
    return (
      <div className="flex items-center gap-2">
        {status.checking ? (
          <RefreshCw size={16} className="text-surface-400 animate-spin" />
        ) : status.connected ? (
          <Wifi size={16} className="text-accent-500" />
        ) : (
          <WifiOff size={16} className="text-surface-400" />
        )}
        <span className={clsx(
          'text-sm',
          status.connected ? 'text-accent-600' : 'text-surface-500'
        )}>
          {status.checking ? 'Checking...' : status.connected ? 'Anki Connected' : 'Anki Not Connected'}
        </span>
        <button
          onClick={checkConnection}
          disabled={status.checking}
          className="p-1 hover:bg-surface-100 rounded"
          title="Refresh connection"
        >
          <RefreshCw size={14} className={clsx(
            'text-surface-400',
            status.checking && 'animate-spin'
          )} />
        </button>
      </div>
    );
  }

  return (
    <div className="card p-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold text-surface-900">AnkiConnect Status</h3>
        <button
          onClick={checkConnection}
          disabled={status.checking}
          className="btn-secondary btn-sm inline-flex items-center gap-1"
        >
          <RefreshCw size={14} className={status.checking ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      <div className="flex items-center gap-3 mb-4">
        <div className={clsx(
          'w-12 h-12 rounded-xl flex items-center justify-center',
          status.connected ? 'bg-accent-100' : 'bg-surface-100'
        )}>
          {status.checking ? (
            <RefreshCw size={24} className="text-surface-400 animate-spin" />
          ) : status.connected ? (
            <CheckCircle size={24} className="text-accent-600" />
          ) : (
            <AlertCircle size={24} className="text-surface-400" />
          )}
        </div>
        <div>
          <p className={clsx(
            'font-medium',
            status.connected ? 'text-accent-600' : 'text-surface-600'
          )}>
            {status.checking
              ? 'Checking connection...'
              : status.connected
                ? 'Connected to Anki'
                : 'Not Connected'}
          </p>
          {status.connected && status.version && (
            <p className="text-sm text-surface-500">
              AnkiConnect v{status.version}
            </p>
          )}
          {!status.connected && status.error && (
            <p className="text-sm text-danger-600">{status.error}</p>
          )}
        </div>
      </div>

      {!status.connected && !status.checking && (
        <div className="bg-surface-50 rounded-lg p-4 text-sm">
          <p className="font-medium text-surface-900 mb-2">To connect:</p>
          <ol className="list-decimal list-inside space-y-2 text-surface-600">
            <li>Open Anki on your computer</li>
            <li>
              Install the{' '}
              <a
                href="https://ankiweb.net/shared/info/2055492159"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary-600 hover:underline inline-flex items-center gap-1"
              >
                AnkiConnect plugin
                <ExternalLink size={12} />
              </a>
            </li>
            <li>Restart Anki after installation</li>
            <li>
              Configure CORS: In Anki, go to <span className="font-mono text-xs bg-surface-200 px-1 rounded">Tools → Add-ons → AnkiConnect → Config</span> and add:
              <pre className="mt-1 p-2 bg-surface-200 rounded text-xs overflow-x-auto">
{`{
  "webCorsOriginList": [
    "http://localhost:3000"
  ]
}`}
              </pre>
            </li>
            <li>Click Refresh above to check connection</li>
          </ol>
        </div>
      )}
    </div>
  );
}
