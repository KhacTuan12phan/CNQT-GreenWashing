'use client';

import { API_SCOPES, type ApiKey, type ApiScope } from '@cnqt/shared';
import { Loader2Icon, PlusIcon, RotateCwIcon, BanIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { ConfirmDialog, EmptyBlock, ErrorBlock, LoadingBlock, PageHeader, SecretDialog } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Checkbox, Field, FieldHelp, Input, Label } from '@/components/ui/form-controls';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { useApiKeyMutations, useApiKeys } from '@/lib/queries';
import { useToastError } from '@/lib/use-api-error';
import { formatDateTime, formatNumber } from '@/lib/utils';

function statusOf(k: ApiKey): 'active' | 'revoked' | 'expired' {
  if (k.revokedAt) return 'revoked';
  if (k.expiresAt && new Date(k.expiresAt) <= new Date()) return 'expired';
  return 'active';
}

function CreateKeyDialog({ onCreated }: { onCreated: (secret: string) => void }) {
  const t = useTranslations('apiKeys');
  const tc = useTranslations('common');
  const { create } = useApiKeyMutations();
  const toastError = useToastError();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [scopes, setScopes] = useState<ApiScope[]>([...API_SCOPES]);
  const [rate, setRate] = useState(60);
  const [quota, setQuota] = useState<string>('10000');

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <PlusIcon /> {t('new')}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('new')}</DialogTitle>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate(
              {
                name: name.trim(),
                scopes,
                rateLimitPerMin: rate,
                monthlyQuota: quota.trim() === '' ? null : Number(quota),
              },
              {
                onSuccess: (res) => {
                  setOpen(false);
                  setName('');
                  onCreated(res.secret);
                },
                onError: toastError,
              },
            );
          }}
        >
          <Field>
            <Label htmlFor="k-name">{t('name')}</Label>
            <Input id="k-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('namePlaceholder')} required />
          </Field>
          <Field>
            <Label>{t('scopes')}</Label>
            <div className="flex flex-wrap gap-4">
              {API_SCOPES.map((s) => (
                <label key={s} className="flex items-center gap-2 font-mono text-xs">
                  <Checkbox
                    checked={scopes.includes(s)}
                    onChange={(e) => setScopes((cur) => (e.target.checked ? [...cur, s] : cur.filter((x) => x !== s)))}
                  />
                  {s}
                </label>
              ))}
            </div>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field>
              <Label htmlFor="k-rate">{t('rateLimit')}</Label>
              <Input id="k-rate" type="number" min={1} max={10000} value={rate} onChange={(e) => setRate(Number(e.target.value))} />
            </Field>
            <Field>
              <Label htmlFor="k-quota">{t('quota')}</Label>
              <Input id="k-quota" type="number" min={1} value={quota} onChange={(e) => setQuota(e.target.value)} />
            </Field>
          </div>
          <FieldHelp>{t('quotaHelp')}</FieldHelp>
          <DialogFooter>
            <Button type="submit" disabled={create.isPending || !name.trim() || scopes.length === 0}>
              {create.isPending && <Loader2Icon className="animate-spin" />}
              {tc('create')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function ApiKeysPage() {
  const t = useTranslations('apiKeys');
  const tc = useTranslations('common');
  const locale = useLocale();
  const keys = useApiKeys();
  const { rotate, revoke } = useApiKeyMutations();
  const toastError = useToastError();
  const [secret, setSecret] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ kind: 'rotate' | 'revoke'; key: ApiKey } | null>(null);

  return (
    <>
      <PageHeader title={t('title')} description={t('desc')} actions={<CreateKeyDialog onCreated={setSecret} />} />

      {keys.isLoading ? (
        <LoadingBlock />
      ) : keys.error ? (
        <ErrorBlock error={keys.error} onRetry={() => keys.refetch()} />
      ) : keys.data?.length === 0 ? (
        <EmptyBlock>{t('empty')}</EmptyBlock>
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <THead>
                <TR>
                  <TH>{t('name')}</TH>
                  <TH>{t('prefix')}</TH>
                  <TH>{t('scopes')}</TH>
                  <TH className="text-right">{t('usage')}</TH>
                  <TH className="text-right">{t('rateLimit')}</TH>
                  <TH>{t('lastUsed')}</TH>
                  <TH>{t('status')}</TH>
                  <TH className="text-right">{tc('actions')}</TH>
                </TR>
              </THead>
              <TBody>
                {keys.data!.map((k) => {
                  const st = statusOf(k);
                  return (
                    <TR key={k.id} className={st !== 'active' ? 'opacity-60' : undefined}>
                      <TD className="font-medium">{k.name}</TD>
                      <TD className="font-mono text-xs">{k.prefix}…</TD>
                      <TD>
                        <div className="flex flex-wrap gap-1">
                          {k.scopes.map((s) => (
                            <Badge key={s} variant="outline" className="font-mono">
                              {s}
                            </Badge>
                          ))}
                        </div>
                      </TD>
                      <TD className="text-right tabular-nums">
                        {formatNumber(k.usedInPeriod, locale)} /{' '}
                        {k.monthlyQuota === null ? tc('unlimited') : formatNumber(k.monthlyQuota, locale)}
                      </TD>
                      <TD className="text-right tabular-nums">{k.rateLimitPerMin}</TD>
                      <TD className="text-xs text-muted-foreground">{formatDateTime(k.lastUsedAt, locale) ?? tc('never')}</TD>
                      <TD>
                        <Badge variant={st === 'active' ? 'secondary' : st === 'revoked' ? 'destructive' : 'warning'}>
                          {t(st)}
                        </Badge>
                      </TD>
                      <TD className="text-right">
                        {st === 'active' && (
                          <div className="flex justify-end gap-1">
                            <Button variant="ghost" size="sm" onClick={() => setConfirm({ kind: 'rotate', key: k })}>
                              <RotateCwIcon /> {t('rotate')}
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => setConfirm({ kind: 'revoke', key: k })}>
                              <BanIcon /> {t('revoke')}
                            </Button>
                          </div>
                        )}
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <ConfirmDialog
        open={confirm !== null}
        destructive={confirm?.kind === 'revoke'}
        message={
          confirm
            ? t(confirm.kind === 'revoke' ? 'confirmRevoke' : 'confirmRotate', { prefix: confirm.key.prefix })
            : ''
        }
        pending={rotate.isPending || revoke.isPending}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          if (!confirm) return;
          if (confirm.kind === 'revoke') {
            revoke.mutate(confirm.key.id, { onSettled: () => setConfirm(null), onError: toastError });
          } else {
            rotate.mutate(confirm.key.id, {
              onSuccess: (res) => setSecret(res.secret),
              onSettled: () => setConfirm(null),
              onError: toastError,
            });
          }
        }}
      />
      <SecretDialog secret={secret} title={t('secretTitle')} description={t('secretDesc')} onClose={() => setSecret(null)} />
    </>
  );
}
