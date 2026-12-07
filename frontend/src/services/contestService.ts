import { API_BASE_URL } from "@/config/app";
import { downloadFile, fetchJson, sendJson } from "@/lib/http";
import type {
  ContestCity,
  ContestFeatureCollection,
  ContestCommune,
  ContestConfig,
  ContestSchool,
  ContestSchoolInput,
  ExcludedZone,
  ExcludedZoneInput,
  OsmSchoolCandidate,
  ParticipantProfile,
  ReferentParticipant,
  RegistrationInput,
  SchoolImportResult,
  ContestCommuneCollection,
  ContestCommuneInput,
  ContestCommuneRow,
  ShotPosition,
  SimulatedSms,
  Submission,
  SubmissionFields,
  ContestTerritory,
  ModerationDecisionInput,
  ModerationItem,
  ModerationQueue,
  ModerationReasons,
  JudgingProgress,
  JuryMarks,
  JuryPhoto,
  JuryPhotoList,
  AdminParticipant,
  AdminSubmission,
  AdminSubmissionFilters,
  AdminSubmissionList,
  AdminTeam,
  ContestSettings,
  ContestDashboard,
  PageMeta,
  Ranking,
} from "@/types/contest";
import type { AuthUser } from "@/types/auth";

const CONTEST_URL = `${API_BASE_URL}/v1/contest`;

type FeatureCollection = ContestFeatureCollection;

const get = <T>(path: string, signal?: AbortSignal) =>
  fetchJson<{ data: T }>(`${CONTEST_URL}${path}`, { signal, cache: "no-store" }).then((response) => response.data);

const query = (params: Record<string, string | number | boolean | null | undefined>) => {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== null && value !== undefined && value !== "") search.set(key, String(value));
  });
  const text = search.toString();
  return text ? `?${text}` : "";
};

export function getContestConfig(signal: AbortSignal): Promise<ContestConfig> {
  return get<ContestConfig>("/config", signal);
}

/* ---------- Cities, communes ---------- */

export function listContestCities(signal?: AbortSignal): Promise<ContestCity[]> {
  return get<ContestCity[]>("/cities", signal);
}

export function updateContestCity(id: number, input: { registration_open?: boolean; display_name?: string }): Promise<ContestCity> {
  return sendJson<{ data: ContestCity }>(`${CONTEST_URL}/cities/${id}`, "PATCH", input).then((response) => response.data);
}

export function listContestCommunes(cityId: number, signal?: AbortSignal): Promise<ContestCommune[]> {
  return get<ContestCommune[]>(`/cities/${cityId}/communes`, signal);
}

/* ---------- Contest communes (outline = district of the map) ---------- */

/** Open communes for the public; every commune of the contest cities for the staff. */
export function listCommuneRows(cityId: number | null, signal?: AbortSignal): Promise<ContestCommuneRow[]> {
  return get<ContestCommuneRow[]>(`/communes${query({ city_id: cityId })}`, signal);
}

export function getCommunesGeojson(cityId: number | null, signal?: AbortSignal): Promise<ContestCommuneCollection> {
  return fetchJson<ContestCommuneCollection>(`${CONTEST_URL}/communes/geojson${query({ city_id: cityId })}`, { signal, cache: "no-store" });
}

/** Places and opening of a commune, addressed by its district. */
export function updateCommune(districtId: number, input: ContestCommuneInput): Promise<ContestCommuneRow> {
  return sendJson<{ data: ContestCommuneRow }>(`${CONTEST_URL}/communes/${districtId}`, "PATCH", input).then((response) => response.data);
}

/* ---------- Excluded zones ---------- */

export function listExcludedZones(cityId: number | null, signal?: AbortSignal): Promise<ExcludedZone[]> {
  return get<ExcludedZone[]>(`/excluded-zones${query({ city_id: cityId })}`, signal);
}

export function getExcludedZonesGeojson(cityId: number | null, signal?: AbortSignal): Promise<FeatureCollection> {
  return fetchJson<FeatureCollection>(`${CONTEST_URL}/excluded-zones/geojson${query({ city_id: cityId })}`, { signal, cache: "no-store" });
}

export function createExcludedZone(input: ExcludedZoneInput): Promise<ExcludedZone> {
  return sendJson<{ data: ExcludedZone }>(`${CONTEST_URL}/excluded-zones`, "POST", input).then((response) => response.data);
}

export function updateExcludedZone(id: number, input: Partial<ExcludedZoneInput>): Promise<ExcludedZone> {
  return sendJson<{ data: ExcludedZone }>(`${CONTEST_URL}/excluded-zones/${id}`, "PATCH", input).then((response) => response.data);
}

export function deleteExcludedZone(id: number): Promise<void> {
  return fetchJson<void>(`${CONTEST_URL}/excluded-zones/${id}`, { method: "DELETE" });
}

/* ---------- Schools ---------- */

export function listContestSchools(filters: { cityId?: number | null; q?: string }, signal?: AbortSignal): Promise<ContestSchool[]> {
  return get<ContestSchool[]>(`/schools${query({ city_id: filters.cityId, q: filters.q })}`, signal);
}

export function createContestSchool(input: ContestSchoolInput): Promise<ContestSchool> {
  return sendJson<{ data: ContestSchool }>(`${CONTEST_URL}/schools`, "POST", input).then((response) => response.data);
}

export function updateContestSchool(id: number, input: Partial<ContestSchoolInput>): Promise<ContestSchool> {
  return sendJson<{ data: ContestSchool }>(`${CONTEST_URL}/schools/${id}`, "PATCH", input).then((response) => response.data);
}

export function deleteContestSchool(id: number): Promise<void> {
  return fetchJson<void>(`${CONTEST_URL}/schools/${id}`, { method: "DELETE" });
}

export function listOsmSchoolCandidates(cityId: number, signal?: AbortSignal): Promise<OsmSchoolCandidate[]> {
  return get<OsmSchoolCandidate[]>(`/cities/${cityId}/osm-schools`, signal);
}

/** All or nothing: an invalid line rejects the file (HttpError 422, one message per line in fieldErrors.file). */
export function importContestSchools(file: File, source: string): Promise<SchoolImportResult> {
  const form = new FormData();
  form.set("file", file);
  form.set("source", source);
  return fetchJson<{ data: SchoolImportResult }>(`${CONTEST_URL}/schools/import`, { method: "POST", body: form }).then((response) => response.data);
}

/* ---------- Participant login and space (lot 2) ---------- */

/** In simulation, `simulated_sms` carries the code to show at the top of the screen. */
export interface SmsAnswer {
  message?: string;
  simulated_sms: SimulatedSms | null;
}

export function requestLoginCode(phone: string): Promise<SmsAnswer> {
  return sendJson<SmsAnswer>(`${CONTEST_URL}/auth/otp`, "POST", { phone });
}

export function verifyLoginCode(phone: string, code: string): Promise<{ user: AuthUser; new_account: boolean; registered: boolean }> {
  return sendJson<{ data: { user: AuthUser; new_account: boolean; registered: boolean } }>(`${CONTEST_URL}/auth/verify`, "POST", { phone, code }).then(
    (response) => response.data,
  );
}

export function getMyProfile(signal?: AbortSignal): Promise<ParticipantProfile> {
  return get<ParticipantProfile>("/me", signal);
}

export function registerParticipant(input: RegistrationInput): Promise<{ data: ParticipantProfile; simulated_sms: SimulatedSms | null }> {
  return sendJson<{ data: ParticipantProfile; simulated_sms: SimulatedSms | null }>(`${CONTEST_URL}/registration`, "POST", input);
}

export function resendGuardianCode(): Promise<SmsAnswer> {
  return sendJson<SmsAnswer>(`${CONTEST_URL}/guardian-consent/resend`, "POST", {});
}

const profileAction = (path: string, method: "POST" | "PUT", body: unknown) =>
  sendJson<{ data: ParticipantProfile }>(`${CONTEST_URL}${path}`, method, body).then((response) => response.data);

export const verifyGuardianCode = (code: string) => profileAction("/guardian-consent/verify", "POST", { code });
export const createTeam = (name: string) => profileAction("/teams", "POST", { name });
export const joinTeam = (inviteCode: string) => profileAction("/teams/join", "POST", { invite_code: inviteCode });
export const leaveTeam = () => profileAction("/teams/leave", "POST", {});
/** Without `neighborhoodId` (undefined), the neighbourhood already chosen is kept when the commune does not change. */
export const reserveCommune = (communeId: number, neighborhoodId?: number | null) =>
  profileAction("/reservation", "PUT", neighborhoodId === undefined ? { commune_id: communeId } : { commune_id: communeId, neighborhood_id: neighborhoodId });

export function cancelReservation(): Promise<void> {
  return fetchJson<void>(`${CONTEST_URL}/reservation`, { method: "DELETE" });
}

export function listReservableCommunes(signal?: AbortSignal): Promise<ContestCommuneCollection> {
  return fetchJson<ContestCommuneCollection>(`${CONTEST_URL}/reservation/communes`, { signal, cache: "no-store" });
}

/* ---------- Referent ---------- */

export function listReferentParticipants(filters: { status?: string; q?: string }, signal?: AbortSignal): Promise<ReferentParticipant[]> {
  return get<ReferentParticipant[]>(`/referent/participants${query({ status: filters.status, q: filters.q })}`, signal);
}

export function approveGuardianConsent(participantId: number): Promise<ReferentParticipant> {
  return sendJson<{ data: ReferentParticipant }>(`${CONTEST_URL}/participants/${participantId}/guardian-consent`, "POST", {}).then((response) => response.data);
}

/* ---------- Lot 3: photos ---------- */

export function getMyTerritory(signal?: AbortSignal): Promise<ContestTerritory> {
  return fetchJson<{ data: ContestTerritory }>(`${CONTEST_URL}/me/territory`, { signal }).then((response) => response.data);
}

export function listMySubmissions(signal?: AbortSignal): Promise<Submission[]> {
  return fetchJson<{ data: Submission[] }>(`${CONTEST_URL}/submissions`, { signal }).then((response) => response.data);
}

/**
 * Multipart body of a photo record (the browser sets the boundary). Local name and language are
 * always sent, empty when absent, so that a correction can also remove them.
 */
function submissionForm(fields: SubmissionFields, position: ShotPosition | null, photo: Blob | null, fileName: string): FormData {
  const form = new FormData();
  form.set("category", fields.category);
  form.set("title", fields.title);
  form.set("neighborhood_id", fields.neighborhood_id !== null ? String(fields.neighborhood_id) : "");
  form.set("local_name", fields.local_name ?? "");
  form.set("local_language", fields.local_name ? (fields.local_language ?? "") : "");
  form.set("story", fields.story);
  form.set("people_declaration", fields.people_declaration);
  if (position && photo) {
    form.set("longitude", String(position.longitude));
    form.set("latitude", String(position.latitude));
    if (position.accuracy_m !== null) form.set("accuracy_m", String(Math.round(position.accuracy_m * 10) / 10));
    form.set("captured_at", position.captured_at);
    form.set("photo", photo, fileName);
  }
  return form;
}

/**
 * Sends a photo. The same client_uuid can be sent again safely: the server answers with the
 * photo already received.
 */
export function sendSubmission(clientUuid: string, fields: SubmissionFields, position: ShotPosition, photo: Blob): Promise<Submission> {
  const form = submissionForm(fields, position, photo, `${clientUuid}.jpg`);
  form.set("client_uuid", clientUuid);
  return fetchJson<{ data: Submission }>(`${CONTEST_URL}/submissions`, { method: "POST", body: form }).then((response) => response.data);
}

/**
 * Correction asked by the moderation (online only): the record, and a new shot only when the
 * reason concerns the photo itself (question Q6).
 */
export function correctSubmission(id: number, fields: SubmissionFields, shot: { position: ShotPosition; photo: Blob } | null): Promise<Submission> {
  const form = submissionForm(fields, shot?.position ?? null, shot?.photo ?? null, `correction-${id}.jpg`);
  return fetchJson<{ data: Submission }>(`${CONTEST_URL}/submissions/${id}/correction`, { method: "POST", body: form }).then((response) => response.data);
}

/** A private photo file (owner only), as a Blob for an object URL: the session cookie is needed. */
export async function fetchSubmissionImage(url: string, signal?: AbortSignal): Promise<Blob> {
  const response = await fetch(url, { credentials: "include", signal });
  if (!response.ok) throw new Error("Photo indisponible.");
  return response.blob();
}

/* ---------- Lot 4: moderation ---------- */

export function listModerationReasons(signal?: AbortSignal): Promise<ModerationReasons> {
  return fetchJson<{ data: ModerationReasons }>(`${CONTEST_URL}/moderation/reasons`, { signal }).then((response) => response.data);
}

export function listModerationQueue(filters: { status: string; city_id?: number | null; commune_id?: number | null; page?: number }, signal?: AbortSignal): Promise<ModerationQueue> {
  const params = new URLSearchParams({ status: filters.status, page: String(filters.page ?? 1) });
  if (filters.city_id) params.set("city_id", String(filters.city_id));
  if (filters.commune_id) params.set("commune_id", String(filters.commune_id));
  return fetchJson<ModerationQueue>(`${CONTEST_URL}/moderation/submissions?${params}`, { signal });
}

export function getModerationItem(id: number, signal?: AbortSignal): Promise<ModerationItem> {
  return fetchJson<{ data: ModerationItem }>(`${CONTEST_URL}/moderation/submissions/${id}`, { signal }).then((response) => response.data);
}

export function decideModeration(id: number, input: ModerationDecisionInput): Promise<ModerationItem> {
  return sendJson<{ data: ModerationItem }>(`${CONTEST_URL}/moderation/submissions/${id}/decision`, "POST", input).then((response) => response.data);
}

/* ---------- Lot 5: jury ---------- */

export function listJuryPhotos(filters: { filter: "all" | "to_score" | "scored"; city_id?: number | null }, signal?: AbortSignal): Promise<JuryPhotoList> {
  const params = new URLSearchParams({ filter: filters.filter });
  if (filters.city_id) params.set("city_id", String(filters.city_id));
  return fetchJson<JuryPhotoList>(`${CONTEST_URL}/judging/photos?${params}`, { signal });
}

export function scoreJuryPhoto(id: number, marks: JuryMarks): Promise<JuryPhoto> {
  return sendJson<{ data: JuryPhoto }>(`${CONTEST_URL}/judging/photos/${id}/score`, "PUT", marks).then((response) => response.data);
}

export function getJudgingProgress(signal?: AbortSignal): Promise<JudgingProgress> {
  return fetchJson<{ data: JudgingProgress }>(`${CONTEST_URL}/judging/progress`, { signal }).then((response) => response.data);
}

export function setJudgingOpen(open: boolean): Promise<JudgingProgress> {
  return sendJson<{ data: JudgingProgress }>(`${CONTEST_URL}/judging/state`, "PUT", { open }).then((response) => response.data);
}

/* ---------- Lot 6: ranking and administration ---------- */


export function getRanking(cityId: number | null, signal?: AbortSignal): Promise<Ranking> {
  return fetchJson<Ranking>(`${CONTEST_URL}/judging/ranking${query({ city_id: cityId })}`, { signal });
}

export function downloadRanking(cityId: number | null): Promise<void> {
  return downloadFile(`${CONTEST_URL}/judging/ranking/export${query({ city_id: cityId })}`, "classement-concours.csv");
}

export function listAdminSubmissions(filters: AdminSubmissionFilters, signal?: AbortSignal): Promise<AdminSubmissionList> {
  return fetchJson<AdminSubmissionList>(`${CONTEST_URL}/admin/submissions${query({ ...filters })}`, { signal });
}

export function downloadAdminSubmissions(filters: AdminSubmissionFilters): Promise<void> {
  const { page: _page, ...rest } = filters;
  void _page;
  return downloadFile(`${CONTEST_URL}/admin/submissions/export${query({ ...rest })}`, "phototheque-concours.csv");
}

export function withdrawSubmission(id: number, reason: string): Promise<AdminSubmission> {
  return sendJson<{ data: AdminSubmission }>(`${CONTEST_URL}/admin/submissions/${id}/withdraw`, "POST", { reason }).then((response) => response.data);
}

export function reinstateSubmission(id: number): Promise<AdminSubmission> {
  return sendJson<{ data: AdminSubmission }>(`${CONTEST_URL}/admin/submissions/${id}/reinstate`, "POST", {}).then((response) => response.data);
}

export function listAdminParticipants(filters: { city_id?: number | null; q?: string; consent?: string; page?: number }, signal?: AbortSignal): Promise<{ data: AdminParticipant[]; meta: PageMeta }> {
  return fetchJson<{ data: AdminParticipant[]; meta: PageMeta }>(`${CONTEST_URL}/admin/participants${query(filters)}`, { signal });
}

export function setParticipantActive(id: number, active: boolean): Promise<AdminParticipant> {
  return sendJson<{ data: AdminParticipant }>(`${CONTEST_URL}/admin/participants/${id}`, "PATCH", { is_active: active }).then((response) => response.data);
}

export function deleteParticipant(id: number): Promise<void> {
  return fetchJson<void>(`${CONTEST_URL}/admin/participants/${id}`, { method: "DELETE" });
}

export function listAdminTeams(filters: { city_id?: number | null; q?: string; dissolved?: boolean; page?: number }, signal?: AbortSignal): Promise<{ data: AdminTeam[]; meta: PageMeta }> {
  return fetchJson<{ data: AdminTeam[]; meta: PageMeta }>(`${CONTEST_URL}/admin/teams${query({ ...filters, dissolved: filters.dissolved ? 1 : null })}`, { signal });
}

export function removeTeamMember(teamId: number, participantId: number): Promise<AdminTeam> {
  return fetchJson<{ data: AdminTeam }>(`${CONTEST_URL}/admin/teams/${teamId}/members/${participantId}`, { method: "DELETE" }).then((response) => response.data);
}

export function dissolveTeam(teamId: number): Promise<AdminTeam> {
  return sendJson<{ data: AdminTeam }>(`${CONTEST_URL}/admin/teams/${teamId}/dissolve`, "POST", {}).then((response) => response.data);
}

export function getContestSettings(signal?: AbortSignal): Promise<ContestSettings> {
  return fetchJson<{ data: ContestSettings }>(`${CONTEST_URL}/settings`, { signal }).then((response) => response.data);
}

export function updateContestSettings(values: Partial<ContestSettings>): Promise<ContestSettings> {
  return sendJson<{ data: ContestSettings }>(`${CONTEST_URL}/settings`, "PATCH", values).then((response) => response.data);
}

/* ---------- Lot 7: pilot dashboard ---------- */

export function getContestDashboard(cityId: number | null, signal?: AbortSignal): Promise<{ data: ContestDashboard; meta: { generated_at: string } }> {
  return fetchJson<{ data: ContestDashboard; meta: { generated_at: string } }>(`${CONTEST_URL}/dashboard${query({ city_id: cityId })}`, { signal, cache: "no-store" });
}
