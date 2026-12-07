import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Pressable, Text } from '@/components/native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { Campaign, ReviewItem, Scores, VenueDetail } from '@/lib/types';
import { distanceMeters, formatDistance } from '@/lib/universities';
import { useLocation } from '@/lib/location';
import { column, useLayout } from '@/lib/useLayout';
import { OpenToGuests } from '@/components/RequireStudent';
import { StudentOnly } from '@/components/StudentOnly';
import { loadFavorites, toggleFavorite } from '@/lib/favorites';
import { StudentPage } from '@/components/StudentPage';
import { Avatar } from '@/components/Avatar';
import { CampaignCard, CampaignCodeModal } from '@/components/CampaignCode';
import { ReviewForm } from '@/components/ReviewForm';
import { priceText } from '@/components/VenueCard';
import { Badge, Banner, Box, Button, H1, H2, H3, Loading, P, Row, ScoreBar, ScoreTile, Small } from '@/components/ui';
import { ConfirmButton } from '@/components/PanelKit';
import { ReportSheet } from '@/components/ReportSheet';
import { HoursTable, OpenBadge } from '@/components/Hours';
import { CATEGORY_ICON, PhotoGallery } from '@/components/Photos';
import { orderTags, topTags } from '@/lib/tags';
import { Icon, IconText } from '@/components/Icon';
import { TagList, TagSummary } from '@/components/Tags';
import { TeamNoteBlock, TeamNoteEditor } from '@/components/TeamNote';
import { OfflineBanner } from '@/components/OfflineBanner';
import { isNetworkError, readCache, saveCache } from '@/lib/offline';
import { openDirections } from '@/lib/directions';
import { REVIEW_REPORT_REASONS, VENUE_REPORT_REASONS } from '@/lib/reports';
import { CATEGORY_LABEL, CRITERIA, colors, fonts, scoreColor } from '@/theme';
import { dateLocale } from '@/i18n';

export default function MekanPage() {
  return (
    <OpenToGuests>
      <StudentPage>
        <MekanDetay />
      </StudentPage>
    </OpenToGuests>
  );
}

function MekanDetay() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { access, isAdmin } = useAuth();
  const { origin } = useLocation();
  const guest = access === 'guest';
  const { isWide } = useLayout();
  const [data, setData] = useState<VenueDetail | null | undefined>(undefined);
  const [fav, setFav] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [modMsg, setModMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [hiding, setHiding] = useState<string | null>(null);
  const [codeFor, setCodeFor] = useState<Campaign | null>(null);
  const [reportReview, setReportReview] = useState<ReviewItem | null>(null);
  const [reportVenue, setReportVenue] = useState(false);
  const [reportMsg, setReportMsg] = useState<{ where: 'venue' | 'review'; text: string } | null>(null);
  // Şikayet sadece güncel doğrulaması olan öğrenciye açık (admin yorumu doğrudan gizler)
  const canReport = access === 'student' && !isAdmin;

  const [offlineAt, setOfflineAt] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const [d, favs] = await Promise.all([api.getVenue(id), loadFavorites(guest).catch(() => [] as string[])]);
      setData(d);
      setFav(favs.includes(id));
      setOfflineAt(null);
      if (d) void saveCache(`venue.${id}`, d);
    } catch (e) {
      // İnternet yoksa bu mekanın son kayıtlı hali (daha önce açıldıysa)
      const cached = isNetworkError(e) ? await readCache<VenueDetail>(`venue.${id}`) : null;
      if (cached) {
        const now = Date.now();
        setData({ ...cached.data, campaigns: cached.data.campaigns.filter((c) => new Date(c.ends_at).getTime() > now) });
        setOfflineAt(cached.at);
      } else {
        setData(null);
      }
    }
  }, [id, guest]);

  useEffect(() => {
    load();
  }, [load]);

  if (data === undefined) return <Loading />;
  if (data === null) {
    return (
      <View>
        <Banner kind="error" text="Mekan bulunamadı." />
        <Button title="Keşfet’e dön" onPress={() => router.replace('/kesfet')} style={{ alignSelf: 'flex-start' }} />
      </View>
    );
  }

  const { venue: v, stats, campaigns, reviews } = data;
  const mine = reviews.find((r) => r.is_mine) ?? null;
  const dist = origin ? distanceMeters(origin.lat, origin.lng, v.lat, v.lng) : null;

  async function save(scores: Scores, comment: string, tags: string[]) {
    setFormError(null);
    setSaved(null);
    setBusy(true);
    try {
      await api.saveReview(v.id, scores, comment, tags);
      await load();
      setSaved(mine ? 'Puanın güncellendi.' : 'Teşekkürler! Puanın kaydedildi.');
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await api.deleteReview(v.id);
      await load();
      setSaved('Yorumun silindi.');
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function toggleFav() {
    setFav((f) => !f);
    try {
      await toggleFavorite(guest, v.id);
    } catch {
      setFav((f) => !f);
    }
  }

  // ----- Başlık alanı -----
  const header = (
    <View style={{ marginBottom: 20 }}>
      {/* Geri: çerçeveli ok + yol (Keşfet / mekan adı) */}
      <Row style={{ gap: 10, marginBottom: 14, alignSelf: 'flex-start', maxWidth: '100%' }}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/kesfet'))}
          accessibilityRole="link"
          accessibilityLabel="Keşfet'e dön"
          hitSlop={6}
          style={({ hovered, pressed }: any) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            paddingVertical: 5,
            paddingLeft: 8,
            paddingRight: 12,
            borderWidth: 2,
            borderColor: colors.ink,
            backgroundColor: hovered || pressed ? colors.orange : colors.card,
          })}
        >
          <Icon name="arrow-left" size={16} color={colors.ink} />
          <Text style={{ fontFamily: fonts.pixel, fontSize: 17, lineHeight: 19, color: colors.ink }}>Keşfet</Text>
        </Pressable>
        <Small numberOfLines={1} style={{ flexShrink: 1 }}>
          / {CATEGORY_LABEL[v.category] ?? v.category} / {v.name}
        </Small>
      </Row>
      {offlineAt ? <OfflineBanner at={offlineAt} onRetry={load} /> : null}
      {/* Solda ad + bilgiler + durum (arada boşluk yok); sağda favori ve altında yol tarifi */}
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
        <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 420 }}>
          <H1 raw style={{ fontSize: isWide ? 46 : 34 }}>{v.name}</H1>
          {/* Bilgi satırı: her bilgi kendi ikonuyla, sığmazsa alt satıra geçer */}
          <Row style={{ flexWrap: 'wrap', columnGap: 18, rowGap: 6, marginTop: 8 }}>
            <IconText icon={CATEGORY_ICON[v.category] ?? 'store'} style={{ maxWidth: '100%' }} textStyle={{ fontSize: 14, lineHeight: 19 }}>
              {`${CATEGORY_LABEL[v.category] ?? v.category} · ${priceText(v.price_level)}`}
            </IconText>
            <IconText icon="map-pin" style={{ maxWidth: '100%' }} textStyle={{ fontSize: 14, lineHeight: 19 }}>
              {`${v.district}${v.address ? `, ${v.address}` : ''}`}
            </IconText>
            {dist != null ? (
              <IconText icon="footprints" style={{ maxWidth: '100%' }} textStyle={{ fontSize: 14, lineHeight: 19 }}>
                {`${formatDistance(dist)}${dist < 3000 ? ` · ~${Math.max(1, Math.round(dist / 80))} dk yürüyüş` : ''} · ${
                  origin?.source === 'gps' ? 'sana göre' : `${origin?.label} konumuna göre`
                }`}
              </IconText>
            ) : null}
          </Row>

          {/* Durum + bildirim */}
          <Row style={{ flexWrap: 'wrap', columnGap: 18, rowGap: 8, marginTop: 12 }}>
            <OpenBadge hours={v.hours} />
            {canReport ? (
              <Pressable
                onPress={() => {
                  setReportMsg(null);
                  setReportVenue(true);
                }}
                accessibilityRole="button"
                hitSlop={8}
              >
                <IconText icon="flag" textStyle={{ textDecorationLine: 'underline' }}>
                  Bilgi yanlış mı? Bildir
                </IconText>
              </Pressable>
            ) : null}
          </Row>
        </View>
        <View style={{ gap: 8, minWidth: 176, flexDirection: isWide ? 'column' : 'row', flexWrap: 'wrap' }}>
          <Button
            small
            variant={fav ? 'danger' : 'secondary'}
            icon="heart"
            title={fav ? 'Favorilerde' : 'Favorilere ekle'}
            onPress={toggleFav}
          />
          <Button
            small
            variant="secondary"
            icon="navigation"
            title="Yol tarifi"
            onPress={() => void openDirections(v.lat, v.lng, dist)}
            accessibilityHint="Google Maps'te açılır; konumunu Google Maps kendisi kullanır"
          />
        </View>
      </Row>
      {reportMsg?.where === 'venue' ? (
        <View style={{ marginTop: 10 }}>
          <Banner kind="ok" text={reportMsg.text} />
        </View>
      ) : null}
    </View>
  );

  // ----- Bilgi: fotoğraf, puanlar, saatler -----
  const hasPhotos = (v.photos?.length ?? 0) > 0;
  const info = (
      <View style={{ flexDirection: isWide ? 'row' : 'column', gap: 20, alignItems: 'stretch' }}>
        {/* Fotoğraf varsa kutu yan kutuyla aynı boya uzamaz; fotoğraf 4:3 kalır */}
        <Box
          padded={false}
          fill={isWide && !hasPhotos}
          style={isWide ? [column(isWide, 1), hasPhotos && { alignSelf: 'flex-start' }] : undefined}
        >
          <PhotoGallery photos={v.photos} category={v.category} name={v.name} fill={isWide} />
          {v.description ? <P raw style={{ padding: 12, fontSize: 14 }}>{v.description}</P> : null}
        </Box>
        <View style={column(isWide, 1.2)}>
          <Box style={isWide ? { height: '100%' } : undefined}>
            <Row style={{ gap: 14, marginBottom: 12 }}>
              <ScoreTile value={stats.avg_overall} size={64} />
              <View style={{ flex: 1 }}>
                <H3>Öğrenci puanı</H3>
                <Small>{stats.review_count > 0 ? `${stats.review_count} doğrulanmış öğrenci` : 'Henüz puan yok'}</Small>
              </View>
            </Row>
            {CRITERIA.map((c) => (
              <ScoreBar key={c.key} label={c.label} value={(stats as any)[`avg_${c.key}`]} />
            ))}
            {topTags(stats.tag_counts).length > 0 ? (
              <View style={{ borderTopWidth: 2, borderColor: colors.ink, marginTop: 12, paddingTop: 10 }}>
                <H3 style={{ fontSize: 18, marginBottom: 6 }}>Öğrenciler ne diyor?</H3>
                <TagSummary counts={stats.tag_counts} />
              </View>
            ) : null}
            <View style={{ borderTopWidth: 2, borderColor: colors.ink, marginTop: 12, paddingTop: 10 }}>
              <H3 style={{ fontSize: 18, marginBottom: 4 }}>Çalışma saatleri</H3>
              <HoursTable hours={v.hours} />
            </View>
          </Box>
        </View>
      </View>
  );

  // ----- Yorumlar -----
  const reviewList = (
      <View>
        <H2 style={{ marginBottom: 12 }}>Yorumlar ({reviews.length})</H2>
        {modMsg ? <Banner kind={modMsg.kind} text={modMsg.text} /> : null}
        {reportMsg?.where === 'review' ? <Banner kind="ok" text={reportMsg.text} /> : null}
        {reviews.length === 0 ? <Small>Henüz yorum yok.</Small> : null}
        {reviews.map((r) => {
          const avg = (r.price + r.study + r.portion + r.vibe) / 4;
          const isMine = r.is_mine;
          return (
            <Box key={r.id} bg={isMine ? colors.orangeSoft : colors.card} style={{ marginBottom: 12 }} padded={false}>
              <View style={{ padding: 14 }}>
                {/* Kim, ne zaman, ortalama kaç verdi */}
                <Row style={{ gap: 12, alignItems: 'flex-start' }}>
                  <Avatar config={r.avatar} size={40} framed />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Row style={{ gap: 6, flexWrap: 'wrap' }}>
                      <H3 raw style={{ fontSize: 18 }}>{r.display_name}</H3>
                      {isMine ? <Badge text="SEN" bg={colors.orange} /> : null}
                      <Badge
                        icon="badge-check"
                        text={`ÖĞRENCİ${r.university_short ? ' · ' + r.university_short : ''}`}
                        bg={colors.blueSoft}
                      />
                    </Row>
                    <Small style={{ marginTop: 2 }}>{new Date(r.updated_at).toLocaleDateString(dateLocale())}</Small>
                  </View>
                  <ScoreTile value={avg} size={42} />
                </Row>

                {/* Dört kriter tek satırda; rakamın rengi puanı gösterir */}
                <Row style={{ flexWrap: 'wrap', gap: 14, marginTop: 12 }}>
                  {CRITERIA.map((c) => {
                    const val = (r as any)[c.key] as number;
                    return (
                      <Row key={c.key} style={{ gap: 6 }}>
                        <Text style={{ fontFamily: fonts.pixel, fontSize: 15, color: colors.muted }}>{c.label}</Text>
                        <View
                          style={{
                            minWidth: 22,
                            paddingHorizontal: 4,
                            borderWidth: 2,
                            borderColor: colors.ink,
                            backgroundColor: scoreColor(val),
                            alignItems: 'center',
                          }}
                        >
                          <Text style={{ fontWeight: '800', fontSize: 12, color: colors.ink }}>{val}</Text>
                        </View>
                      </Row>
                    );
                  })}
                </Row>

                {r.comment ? <P raw style={{ marginTop: 10, fontSize: 15 }}>{r.comment}</P> : null}
                {r.tags && r.tags.length > 0 ? <TagList tags={orderTags(r.tags)} style={{ marginTop: 10 }} /> : null}

                {r.owner_reply ? (
                  <View
                    style={{
                      marginTop: 12,
                      borderLeftWidth: 4,
                      borderColor: colors.accentText,
                      backgroundColor: colors.orangeSoft,
                      paddingHorizontal: 10,
                      paddingVertical: 8,
                    }}
                  >
                    <IconText icon="store" color={colors.ink} textStyle={{ fontWeight: '700' }}>
                      Mekanın cevabı
                    </IconText>
                    <P raw style={{ fontSize: 14, marginTop: 4 }}>{r.owner_reply}</P>
                  </View>
                ) : null}

                {isAdmin ? (
                  <TeamNoteEditor r={r} onSaved={load} />
                ) : r.team_note ? (
                  <TeamNoteBlock text={r.team_note} />
                ) : null}
              </View>

              {/* Eylem şeridi: solda oylar, sağda Şikayet; aynı satırda */}
              {canReport || (r.helpful_count ?? 0) > 0 || (r.unhelpful_count ?? 0) > 0 ? (
                <Row
                  style={{
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 10,
                    borderTopWidth: 2,
                    borderColor: colors.ink,
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                  }}
                >
                  <VoteButtons r={r} canVote={canReport && !isMine} onChanged={load} />
                  {canReport && !isMine ? (
                    r.reported_by_me ? (
                      <IconText icon="flag">Şikayet ettin · inceleniyor</IconText>
                    ) : (
                      <Pressable
                        onPress={() => {
                          setReportMsg(null);
                          setReportReview(r);
                        }}
                        accessibilityRole="button"
                        hitSlop={8}
                      >
                        <IconText icon="flag">Şikayet et</IconText>
                      </Pressable>
                    )
                  ) : null}
                </Row>
              ) : null}

              <View style={{ paddingHorizontal: 14 }}>
                  {isAdmin && !isMine ? (
                    // Admin denetimi: yorumu bulunduğu yerden gizler. Yetkiyi veritabanı ayrıca kontrol eder.
                    <Row style={{ marginVertical: 12, gap: 10, flexWrap: 'wrap' }}>
                      <ConfirmButton
                        title="Gizle"
                        confirmTitle="GİZLENSİN Mİ?"
                        variant="secondary"
                        loading={hiding === r.id}
                        onConfirm={async () => {
                          setHiding(r.id);
                          setModMsg(null);
                          try {
                            await api.adminSetReviewHidden(r.id, true);
                            await load();
                            setModMsg({
                              kind: 'ok',
                              text: `${r.display_name} adlı öğrencinin yorumu gizlendi; puan ortalamasından da çıkarıldı. Geri açmak için: Admin paneli → Yorumlar → Gizlenenler.`,
                            });
                          } catch (e) {
                            setModMsg({ kind: 'error', text: errorMessage(e) });
                          } finally {
                            setHiding(null);
                          }
                        }}
                      />
                      {r.owner_reply ? (
                        <ConfirmButton
                          title="Mekan cevabını sil"
                          confirmTitle="CEVAP SİLİNSİN Mİ?"
                          variant="secondary"
                          loading={hiding === `cevap-${r.id}`}
                          onConfirm={async () => {
                            setHiding(`cevap-${r.id}`);
                            setModMsg(null);
                            try {
                              await api.replyToReview(r.id, null);
                              await load();
                              setModMsg({ kind: 'ok', text: 'Mekanın cevabı silindi.' });
                            } catch (e) {
                              setModMsg({ kind: 'error', text: errorMessage(e) });
                            } finally {
                              setHiding(null);
                            }
                          }}
                        />
                      ) : null}
                    </Row>
                  ) : null}
              </View>
            </Box>
          );
        })}
      </View>
  );

  // ----- Sağ sütun: kampanyalar ve puan formu -----
  const right = (
    <View style={{ gap: 4 }}>
      {campaigns.length > 0 ? (
        campaigns.map((c) => <CampaignCard key={c.id} c={c} onGetCode={() => setCodeFor(c)} />)
      ) : (
        <Box bg={colors.paper} style={{ marginBottom: 12 }}>
          <Text style={{ fontFamily: fonts.pixel, fontSize: 17, color: colors.ink }}>Aktif kampanya yok</Text>
          <Small>Favorilere eklersen yeni kampanyalar çıktığında haberin olur (V2).</Small>
        </Box>
      )}
      {saved ? <Banner kind="ok" text={saved} /> : null}
      <StudentOnly what="puan vermek ve yorum yazmak">
      <ReviewForm
        isEdit={!!mine}
        initial={mine ? { price: mine.price, study: mine.study, portion: mine.portion, vibe: mine.vibe } : null}
        initialComment={mine?.comment ?? ''}
        initialTags={mine?.tags ?? []}
        busy={busy}
        error={formError}
        onSave={save}
        onDelete={remove}
      />
      </StudentOnly>
    </View>
  );

  return (
    <>
      {header}
      {isWide ? (
        <View style={{ flexDirection: 'row', gap: 28, alignItems: 'flex-start' }}>
          <View style={[column(isWide, 1.6), { gap: 20 }]}>
            {info}
            {reviewList}
          </View>
          <View style={column(isWide, 1)}>{right}</View>
        </View>
      ) : (
        // Telefonda: önce mekanın bilgisi, sonra kampanya + puan formu, en son yorumlar
        <View style={{ gap: 20 }}>
          {info}
          {right}
          {reviewList}
        </View>
      )}
      <CampaignCodeModal campaign={codeFor} venueName={v.name} onClose={() => setCodeFor(null)} />
      <ReportSheet
        visible={!!reportReview}
        title="Yorumu şikayet et"
        intro={`${reportReview?.display_name ?? ''} adlı öğrencinin yorumu admin'e iletilir. Kimliğin yorum sahibine gösterilmez. Aynı yorumu 3 farklı öğrenci şikayet ederse yorum, admin bakana kadar gizlenir.`}
        reasons={REVIEW_REPORT_REASONS}
        onClose={() => setReportReview(null)}
        onSubmit={async (reason, note) => {
          await api.reportReview(reportReview!.id, reason, note);
          setReportReview(null);
          setReportMsg({ where: 'review', text: 'Şikayetin alındı, teşekkürler. Admin inceleyecek.' });
          await load();
        }}
      />
      <ReportSheet
        visible={reportVenue}
        title="Mekan bilgisini bildir"
        intro={`${v.name} için gördüğün sorunu seç. Bildirimin admin'e gider; mekana kimliğin gösterilmez.`}
        reasons={VENUE_REPORT_REASONS}
        onClose={() => setReportVenue(false)}
        onSubmit={async (reason, note) => {
          await api.reportVenue(v.id, reason, note);
          setReportVenue(false);
          setReportMsg({ where: 'venue', text: 'Bildirimin alındı, teşekkürler. Admin kontrol edip düzeltecek.' });
        }}
      />
    </>
  );
}

/**
 * Yorum oyları: öğrenci başkasının yorumuna "Faydalı" ya da "Faydalı değil" der
 * (tek oy; aynı butona tekrar basınca geri alır). İki sayı da herkese açıktır.
 */
function VoteButtons({ r, canVote, onChanged }: { r: ReviewItem; canVote: boolean; onChanged: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const up = r.helpful_count ?? 0;
  const down = r.unhelpful_count ?? 0;
  const mine = r.my_vote ?? (r.voted_by_me ? 1 : 0);
  if (!canVote) {
    if (up === 0 && down === 0) return <View />;
    return (
      <Row style={{ gap: 14, flexWrap: 'wrap' }}>
        {up > 0 ? <IconText icon="thumbs-up">{`${up} faydalı`}</IconText> : null}
        {down > 0 ? <IconText icon="thumbs-down">{`${down} faydalı değil`}</IconText> : null}
      </Row>
    );
  }
  const send = async (v: 1 | -1) => {
    setBusy(true);
    setErr(null);
    try {
      await api.setReviewVote(r.id, mine === v ? 0 : v);
      await onChanged();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const btn = (v: 1 | -1) => {
    const on = mine === v;
    const n = v === 1 ? up : down;
    const label = v === 1 ? (on ? 'Faydalı buldun' : 'Faydalı') : on ? 'Faydalı bulmadın' : 'Faydalı değil';
    return (
      <Pressable
        key={v}
        onPress={() => send(v)}
        disabled={busy}
        accessibilityRole="button"
        accessibilityState={{ selected: on, busy }}
        aria-pressed={on}
        accessibilityLabel={
          v === 1
            ? on ? 'Faydalı oyunu geri al' : 'Bu yorumu faydalı buldum'
            : on ? '"Faydalı değil" oyunu geri al' : 'Bu yorumu faydalı bulmadım'
        }
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          borderWidth: 2,
          borderColor: colors.ink,
          backgroundColor: on ? (v === 1 ? colors.greenSoft : colors.redSoft) : colors.paper,
          paddingHorizontal: 10,
          paddingVertical: 4,
          opacity: busy ? 0.6 : 1,
        }}
      >
        <Icon
          name={v === 1 ? 'thumbs-up' : 'thumbs-down'}
          size={14}
          color={colors.ink}
          fill={on ? (v === 1 ? colors.green : colors.red) : undefined}
        />
        <Small style={{ color: colors.ink, fontWeight: '700' }}>
          {label}
          {n > 0 ? ` · ${n}` : ''}
        </Small>
      </Pressable>
    );
  };
  return (
    <View>
      <Row style={{ gap: 8, flexWrap: 'wrap' }}>
        {btn(1)}
        {btn(-1)}
      </Row>
      {err ? <Small style={{ color: colors.red, marginTop: 4 }}>{err}</Small> : null}
    </View>
  );
}
