'use client';

import { CONTENT_LANGUAGES, type ContentLanguage, type ListingInput } from '@cnqt/shared';
import { Loader2Icon, ShuffleIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useRef, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input, Label, Textarea } from '@/components/ui/form-controls';
import { useRouter } from '@/i18n/navigation';
import { useListingMutations } from '@/lib/queries';
import { generateSampleListing, type SampleListing } from '@/lib/sample-listing';
import { useToastError } from '@/lib/use-api-error';
import { cn } from '@/lib/utils';

/** Phần văn bản nhập riêng cho từng ngôn ngữ. */
interface TextState {
  title: string;
  description: string;
  bullets: string;
  badges: string;
}

interface FormState {
  /** Ngôn ngữ gốc của sản phẩm (cột language). */
  language: ContentLanguage;
  text: Record<ContentLanguage, TextState>;
  composition: string;
  certifications: string;
  externalId: string;
  sellerExternalId: string;
  brand: string;
  category: string;
  price: string;
  currency: string;
}

const EMPTY_TEXT: TextState = { title: '', description: '', bullets: '', badges: '' };

const emptyForm = (language: ContentLanguage): FormState => ({
  language,
  text: { vi: EMPTY_TEXT, en: EMPTY_TEXT },
  composition: '',
  certifications: '',
  externalId: '',
  sellerExternalId: '',
  brand: '',
  category: '',
  price: '',
  currency: 'EUR',
});

function fromSample(s: SampleListing, language: ContentLanguage): FormState {
  const text = (l: ContentLanguage): TextState => ({
    title: s.text[l].title,
    description: s.text[l].description,
    bullets: s.text[l].bullets.join('\n'),
    badges: s.text[l].badges.join('\n'),
  });
  return {
    language,
    text: { vi: text('vi'), en: text('en') },
    composition: s.composition,
    certifications: s.certifications.join('\n'),
    externalId: s.externalId,
    sellerExternalId: s.sellerExternalId,
    brand: s.brand,
    category: s.category[language],
    price: s.price,
    currency: s.currency,
  };
}

const lines = (s: string) =>
  s
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean);

const textInput = (t: TextState) => ({
  title: t.title.trim(),
  description: t.description,
  bullets: lines(t.bullets),
  badges: lines(t.badges),
});

function toInput(f: FormState): Partial<ListingInput> & { title: string } {
  const price = f.price.trim() === '' ? undefined : Number(f.price.replace(',', '.'));
  const other = CONTENT_LANGUAGES.find((l) => l !== f.language)!;
  return {
    language: f.language,
    ...textInput(f.text[f.language]),
    // Bản dịch chỉ gửi khi có tên sản phẩm
    translations: f.text[other].title.trim() ? { [other]: textInput(f.text[other]) } : {},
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
  const locale = useLocale();
  const initialLang: ContentLanguage = locale === 'en' ? 'en' : 'vi';
  const [form, setForm] = useState<FormState>(() => emptyForm(initialLang));
  /** Ngôn ngữ đang chỉnh nội dung (tab). */
  const [editing, setEditing] = useState<ContentLanguage>(initialLang);
  const lastSample = useRef<SampleListing['signature'] | null>(null);

  type MetaKey = Exclude<keyof FormState, 'language' | 'text'>;
  const set = (k: MetaKey) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const setText = (k: keyof TextState) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, text: { ...f.text, [editing]: { ...f.text[editing], [k]: e.target.value } } }));
  const text = form.text[editing];
  const primaryTitle = form.text[form.language].title.trim();

  function chooseLanguage(l: ContentLanguage) {
    setForm((f) => ({ ...f, language: l }));
    setEditing(l);
  }

  function fillSample() {
    const sample = generateSampleListing(lastSample.current);
    lastSample.current = sample.signature;
    setForm(fromSample(sample, form.language));
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!primaryTitle) {
      setEditing(form.language);
      return;
    }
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
            <Button type="button" variant="outline" size="sm" onClick={fillSample}>
              <ShuffleIcon />
              {t('fillExample')}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setForm(emptyForm(form.language))}>
              {t('clear')}
            </Button>
          </>
        }
      />

      <form onSubmit={submit} className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle>{t('sectionContent')}</CardTitle>
              <div className="flex items-center gap-2 text-sm">
                <span id="language-label" className="text-muted-foreground">
                  {t('language.label')}
                </span>
                <div role="group" aria-labelledby="language-label" className="inline-flex rounded-lg border border-border p-0.5">
                  {CONTENT_LANGUAGES.map((l) => (
                    <button
                      key={l}
                      type="button"
                      aria-pressed={form.language === l}
                      onClick={() => chooseLanguage(l)}
                      className={cn(
                        'rounded-md px-3 py-1 text-xs font-semibold uppercase transition-colors',
                        form.language === l ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div role="tablist" aria-label={t('language.tabs')} className="flex gap-4 border-b border-border">
              {CONTENT_LANGUAGES.map((l) => (
                <button
                  key={l}
                  type="button"
                  role="tab"
                  aria-selected={editing === l}
                  onClick={() => setEditing(l)}
                  className={cn(
                    '-mb-px border-b-2 pb-2 text-sm transition-colors',
                    editing === l ? 'border-primary font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
                  )}
                >
                  {t(`language.names.${l}`)}{' '}
                  <span className="text-xs text-muted-foreground">
                    ({form.language === l ? t('language.original') : t('language.translation')})
                  </span>
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">{t('language.help')}</p>
          </CardHeader>
          <CardContent className="grid gap-4">
            <Field>
              <Label htmlFor="title">
                {t('fields.title')}
                {editing === form.language && ' *'}
              </Label>
              <Input
                id="title"
                required={editing === form.language}
                maxLength={500}
                lang={editing}
                value={text.title}
                onChange={setText('title')}
              />
            </Field>
            <Field>
              <Label htmlFor="description">{t('fields.description')}</Label>
              <Textarea
                id="description"
                rows={5}
                maxLength={20000}
                lang={editing}
                value={text.description}
                onChange={setText('description')}
              />
            </Field>
            <div className="grid gap-4 md:grid-cols-2">
              <Field>
                <Label htmlFor="bullets">{t('fields.bullets')}</Label>
                <Textarea
                  id="bullets"
                  rows={4}
                  placeholder={t('fields.bulletsHelp')}
                  lang={editing}
                  value={text.bullets}
                  onChange={setText('bullets')}
                />
              </Field>
              <Field>
                <Label htmlFor="badges">{t('fields.badges')}</Label>
                <Textarea
                  id="badges"
                  rows={4}
                  placeholder={t('fields.badgesHelp')}
                  lang={editing}
                  value={text.badges}
                  onChange={setText('badges')}
                />
              </Field>
            </div>
            <p className="border-t border-border pt-4 text-xs text-muted-foreground">{t('language.shared')}</p>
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
            disabled={analyze.isPending || primaryTitle === ''}
          >
            {analyze.isPending && <Loader2Icon className="size-4 animate-spin" />}
            {analyze.isPending ? t('submitting') : t('submit')}
          </Button>
        </div>
      </form>
    </>
  );
}
