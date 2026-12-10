'use client';

import { MEMBER_ROLES, type Member, type MemberRole } from '@cnqt/shared';
import { Loader2Icon, Trash2Icon, UserPlusIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { ConfirmDialog, ErrorBlock, LoadingBlock, PageHeader } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Field, Input, Label, Select } from '@/components/ui/form-controls';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { useMe, useMemberMutations, useMembers } from '@/lib/queries';
import { useToastError } from '@/lib/use-api-error';
import { formatDateTime } from '@/lib/utils';

const INVITABLE = MEMBER_ROLES.filter((r) => r !== 'owner') as Exclude<MemberRole, 'owner'>[];

function InviteDialog() {
  const t = useTranslations('members');
  const { invite } = useMemberMutations();
  const toastError = useToastError();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Exclude<MemberRole, 'owner'>>('reviewer');

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <UserPlusIcon /> {t('invite')}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t('invite')}</DialogTitle>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            invite.mutate(
              { email: email.trim(), role },
              {
                onSuccess: () => {
                  setOpen(false);
                  setEmail('');
                },
                onError: toastError,
              },
            );
          }}
        >
          <Field>
            <Label htmlFor="m-email">{t('email')}</Label>
            <Input id="m-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Field>
          <Field>
            <Label htmlFor="m-role">{t('role')}</Label>
            <Select id="m-role" value={role} onChange={(e) => setRole(e.target.value as typeof role)}>
              {INVITABLE.map((r) => (
                <option key={r} value={r}>
                  {t(`roles.${r}`)}
                </option>
              ))}
            </Select>
          </Field>
          <DialogFooter>
            <Button type="submit" disabled={invite.isPending || !email.trim()}>
              {invite.isPending && <Loader2Icon className="animate-spin" />}
              {t('invite')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function MembersPage() {
  const t = useTranslations('members');
  const tc = useTranslations('common');
  const locale = useLocale();
  const me = useMe();
  const members = useMembers();
  const { setRole, remove } = useMemberMutations();
  const toastError = useToastError();
  const [toRemove, setToRemove] = useState<Member | null>(null);
  const myId = me.data?.user.id;
  const iAmOwner = me.data?.user.role === 'owner';

  return (
    <>
      <PageHeader title={t('title')} actions={<InviteDialog />} />
      {members.isLoading ? (
        <LoadingBlock />
      ) : members.error ? (
        <ErrorBlock error={members.error} onRetry={() => members.refetch()} />
      ) : (
        <Card className="overflow-hidden">
          <CardContent className="p-0">
            <Table>
              <THead>
                <TR>
                  <TH>{t('email')}</TH>
                  <TH>{t('role')}</TH>
                  <TH>{t('joined')}</TH>
                  <TH className="text-right">{tc('actions')}</TH>
                </TR>
              </THead>
              <TBody>
                {members.data!.map((m) => {
                  const isMe = m.id === myId;
                  const locked = isMe || (m.role === 'owner' && !iAmOwner);
                  return (
                    <TR key={m.id}>
                      <TD>
                        {m.email ?? '—'} {isMe && <Badge variant="muted">{t('you')}</Badge>}
                      </TD>
                      <TD>
                        <Select
                          className="h-8 w-44"
                          value={m.role}
                          disabled={locked || setRole.isPending}
                          onChange={(e) =>
                            setRole.mutate({ id: m.id, role: e.target.value as MemberRole }, { onError: toastError })
                          }
                        >
                          {MEMBER_ROLES.filter((r) => r !== 'owner' || iAmOwner || m.role === 'owner').map((r) => (
                            <option key={r} value={r}>
                              {t(`roles.${r}`)}
                            </option>
                          ))}
                        </Select>
                      </TD>
                      <TD className="text-xs text-muted-foreground">{formatDateTime(m.createdAt, locale)}</TD>
                      <TD className="text-right">
                        {!locked && (
                          <Button variant="ghost" size="sm" onClick={() => setToRemove(m)}>
                            <Trash2Icon /> {t('remove')}
                          </Button>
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
        open={toRemove !== null}
        message={toRemove ? t('confirmRemove', { email: toRemove.email ?? toRemove.id }) : ''}
        pending={remove.isPending}
        onCancel={() => setToRemove(null)}
        onConfirm={() =>
          toRemove && remove.mutate(toRemove.id, { onSettled: () => setToRemove(null), onError: toastError })
        }
      />
    </>
  );
}
