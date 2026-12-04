'use client';

import { WEBHOOK_EVENTS, type Webhook, type WebhookEvent } from '@cnqt/shared';
import { KeyRoundIcon, Loader2Icon, PlusIcon, Trash2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { ConfirmDialog, EmptyBlock, ErrorBlock, LoadingBlock, PageHeader, SecretDialog } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Checkbox, Field, FieldHelp, Input, Label } from '@/components/ui/form-controls';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { useWebhookMutations, useWebhooks } from '@/lib/queries';
import { useToastError } from '@/lib/use-api-error';

function CreateWebhookDialog({ onCreated }: { onCreated: (secret: string) => void }) {
  const t = useTranslations('webhooks');
  const tc = useTranslations('common');
  const { create } = useWebhookMutations();
  const toastError = useToastError();
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState('');
  const [events, setEvents] = useState<WebhookEvent[]>(['listing.analyzed', 'job.completed']);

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
              { url: url.trim(), events },
              {
                onSuccess: (res) => {
                  setOpen(false);
                  setUrl('');
                  onCreated(res.secret);
                },
                onError: toastError,
              },
            );
          }}
        >
          <Field>
            <Label htmlFor="w-url">{t('url')}</Label>
            <Input id="w-url" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com/hooks/cnqt" required />
          </Field>
          <Field>
            <Label>{t('events')}</Label>
            <div className="grid grid-cols-2 gap-2">
              {WEBHOOK_EVENTS.map((ev) => (
                <label key={ev} className="flex items-center gap-2 font-mono text-xs">
                  <Checkbox
                    checked={events.includes(ev)}
                    onChange={(e) => setEvents((cur) => (e.target.checked ? [...cur, ev] : cur.filter((x) => x !== ev)))}
                  />
                  {ev}
                </label>
              ))}
            </div>
          </Field>
          <FieldHelp>{t('deliveryNote')}</FieldHelp>
          <DialogFooter>
            <Button type="submit" disabled={create.isPending || !url.trim() || events.length === 0}>
              {create.isPending && <Loader2Icon className="animate-spin" />}
              {tc('create')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function WebhooksPage() {
  const t = useTranslations('webhooks');
  const tc = useTranslations('common');
  const hooks = useWebhooks();
  const { toggle, rotate, remove } = useWebhookMutations();
  const toastError = useToastError();
  const [secret, setSecret] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<Webhook | null>(null);

  return (
    <>
      <PageHeader title={t('title')} description={t('desc')} actions={<CreateWebhookDialog onCreated={setSecret} />} />

      {hooks.isLoading ? (
        <LoadingBlock />
      ) : hooks.error ? (
        <ErrorBlock error={hooks.error} onRetry={() => hooks.refetch()} />
      ) : hooks.data?.length === 0 ? (
        <EmptyBlock>{t('empty')}</EmptyBlock>
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <THead>
                <TR>
                  <TH>{t('url')}</TH>
                  <TH>{t('events')}</TH>
                  <TH>{t('status')}</TH>
                  <TH className="text-right">{tc('actions')}</TH>
                </TR>
              </THead>
              <TBody>
                {hooks.data!.map((w) => (
                  <TR key={w.id}>
                    <TD className="max-w-xs truncate font-mono text-xs">{w.url}</TD>
                    <TD>
                      <div className="flex flex-wrap gap-1">
                        {w.events.map((e) => (
                          <Badge key={e} variant="outline" className="font-mono">
                            {e}
                          </Badge>
                        ))}
                      </div>
                    </TD>
                    <TD>
                      <Badge variant={w.active ? 'secondary' : 'muted'}>{w.active ? t('active') : t('inactive')}</Badge>
                    </TD>
                    <TD className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={toggle.isPending}
                          onClick={() => toggle.mutate({ id: w.id, active: !w.active }, { onError: toastError })}
                        >
                          {w.active ? t('disable') : t('enable')}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={rotate.isPending}
                          onClick={() => rotate.mutate(w.id, { onSuccess: (r) => setSecret(r.secret), onError: toastError })}
                        >
                          <KeyRoundIcon /> {t('rotateSecret')}
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => setToDelete(w)}>
                          <Trash2Icon />
                        </Button>
                      </div>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <ConfirmDialog
        open={toDelete !== null}
        message={toDelete ? t('confirmDelete', { url: toDelete.url }) : ''}
        pending={remove.isPending}
        onCancel={() => setToDelete(null)}
        onConfirm={() =>
          toDelete && remove.mutate(toDelete.id, { onSettled: () => setToDelete(null), onError: toastError })
        }
      />
      <SecretDialog secret={secret} title={t('secretTitle')} description={t('secretDesc')} onClose={() => setSecret(null)} />
    </>
  );
}
