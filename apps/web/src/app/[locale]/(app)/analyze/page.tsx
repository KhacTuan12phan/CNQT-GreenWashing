'use client';

import type { ListingInput } from '@cnqt/shared';
import { Loader2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input, Label, Textarea } from '@/components/ui/form-controls';
import { useRouter } from '@/i18n/navigation';
import { useListingMutations } from '@/lib/queries';
import { useToastError } from '@/lib/use-api-error';

interface FormState {
  title: string;
  description: string;
  bullets: string;
  badges: string;
  composition: string;
  certifications: string;
  externalId: string;
  sellerExternalId: string;
  brand: string;
  category: string;
  price: string;
  currency: string;
}

const EMPTY: FormState = {
  title: '',
  description: '',
  bullets: '',
  badges: '',
  composition: '',
  certifications: '',
  externalId: '',
  sellerExternalId: '',
  brand: '',
  category: '',
  price: '',
  currency: 'EUR',
};

const EXAMPLE: FormState = {
  title: 'Recycled Polyester Puffer Jacket - Eco Collection',
  description:
    'Stay warm while saving the planet. This puffer is made with recycled materials and is fully recyclable at end of life. Carbon neutral shipping.',
  bullets: 'Eco-friendly fabric\nWater-repellent finish\nMachine washable',
  badges: 'Eco Certified',
  composition: 'Shell: 20% recycled polyester, 80% polyester; Lining: 100% polyester',
  certifications: 'Eco Certified',
  externalId: 'DEMO-PUFFER-01',
  sellerExternalId: 'S-DEMO',
  brand: 'Demo Outdoor',
  category: 'Outerwear',
  price: '89',
  currency: 'EUR',
};

const lines = (s: string) =>
  s
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean);

function toInput(f: FormState): Partial<ListingInput> & { title: string } {
  const price = f.price.trim() === '' ? undefined : Number(f.price.replace(',', '.'));
  return {
    title: f.title.trim(),
    description: f.description,
    bullets: lines(f.bullets),
    badges: lines(f.badges),
    composition: f.composition.trim(),
    certifications: lines(f.certifications).map((l) => {
      const [label, licenseNo] = l.split('|').map((x) => x.trim());
      return { label: label ?? l, ...(licenseNo ? { licenseNo } : {}) };
    }),
    externalId: f.externalId.trim() || undefined,
    sellerExternalId: f.sellerExternalId.trim() || undefined,
    brand: f.brand.trim() || undefined,
    category: f.category.trim() || undefined,
    price: price !== undefined && Number.isFinite(price) ? price : undefined,
    currency: f.currency.trim() || 'EUR',
  };
}

export default function AnalyzePage() {
  const t = useTranslations('analyze');
  const router = useRouter();
  const { analyze } = useListingMutations();
  const toastError = useToastError();
  const [form, setForm] = useState<FormState>(EMPTY);

  const set = (k: keyof FormState) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  function submit(e: FormEvent) {
    e.preventDefault();
    analyze.mutate(toInput(form), {
      onSuccess: (d) => {
        toast.success(t('done'));
        router.push(`/listings/${d.id}`);
      },
      onError: toastError,
    });
  }

  return (
    <>
      <PageHeader
        title={t('title')}
        actions={
          <>
            <Button type="button" variant="outline" size="sm" onClick={() => setForm(EXAMPLE)}>
              {t('fillExample')}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setForm(EMPTY)}>
              {t('clear')}
            </Button>
          </>
        }
      />

      <form onSubmit={submit} className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>{t('sectionContent')}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <Field>
              <Label htmlFor="title">{t('fields.title')} *</Label>
              <Input id="title" required maxLength={500} value={form.title} onChange={set('title')} />
            </Field>
            <Field>
              <Label htmlFor="description">{t('fields.description')}</Label>
              <Textarea
                id="description"
                rows={5}
                maxLength={20000}
                value={form.description}
                onChange={set('description')}
              />
            </Field>
            <div className="grid gap-4 md:grid-cols-2">
              <Field>
                <Label htmlFor="bullets">{t('fields.bullets')}</Label>
                <Textarea
                  id="bullets"
                  rows={4}
                  placeholder={t('fields.bulletsHelp')}
                  value={form.bullets}
                  onChange={set('bullets')}
                />
              </Field>
              <Field>
                <Label htmlFor="badges">{t('fields.badges')}</Label>
                <Textarea
                  id="badges"
                  rows={4}
                  placeholder={t('fields.badgesHelp')}
                  value={form.badges}
                  onChange={set('badges')}
                />
              </Field>
            </div>
            <Field>
              <Label htmlFor="composition">{t('fields.composition')}</Label>
              <Input
                id="composition"
                maxLength={1000}
                placeholder={t('fields.compositionHelp')}
                value={form.composition}
                onChange={set('composition')}
              />
            </Field>
            <Field>
              <Label htmlFor="certifications">{t('fields.certifications')}</Label>
              <Textarea
                id="certifications"
                rows={2}
                placeholder={t('fields.certificationsHelp')}
                value={form.certifications}
                onChange={set('certifications')}
              />
            </Field>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>{t('sectionMeta')}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <Field>
                <Label htmlFor="externalId">{t('fields.externalId')}</Label>
                <Input id="externalId" maxLength={120} value={form.externalId} onChange={set('externalId')} />
              </Field>
              <Field>
                <Label htmlFor="sellerExternalId">{t('fields.sellerExternalId')}</Label>
                <Input
                  id="sellerExternalId"
                  maxLength={120}
                  value={form.sellerExternalId}
                  onChange={set('sellerExternalId')}
                />
              </Field>
              <div className="grid grid-cols-2 gap-4">
                <Field>
                  <Label htmlFor="brand">{t('fields.brand')}</Label>
                  <Input id="brand" maxLength={120} value={form.brand} onChange={set('brand')} />
                </Field>
                <Field>
                  <Label htmlFor="category">{t('fields.category')}</Label>
                  <Input id="category" maxLength={120} value={form.category} onChange={set('category')} />
                </Field>
                <Field>
                  <Label htmlFor="price">{t('fields.price')}</Label>
                  <Input id="price" inputMode="decimal" value={form.price} onChange={set('price')} />
                </Field>
                <Field>
                  <Label htmlFor="currency">{t('fields.currency')}</Label>
                  <Input id="currency" maxLength={3} value={form.currency} onChange={set('currency')} />
                </Field>
              </div>
            </CardContent>
          </Card>
          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={analyze.isPending || form.title.trim() === ''}
          >
            {analyze.isPending && <Loader2Icon className="size-4 animate-spin" />}
            {analyze.isPending ? t('submitting') : t('submit')}
          </Button>
        </div>
      </form>
    </>
  );
}
