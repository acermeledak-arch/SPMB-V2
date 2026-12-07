import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import type {
  SystemState,
  Registration,
  WizardStep,
  DokumenType,
  UploadedDokumenDraft,
  JalurPendaftaran,
} from '@/types'

// ---------- Admin PIN Session Store ----------
interface AdminAuthStore {
  isAdmin: boolean
  loginAdmin: () => void
  logoutAdmin: () => void
}

export const useAdminAuthStore = create<AdminAuthStore>()(
  persist(
    (set) => ({
      isAdmin: false,
      loginAdmin: () => set({ isAdmin: true }),
      logoutAdmin: () => set({ isAdmin: false }),
    }),
    {
      name: 'spmb-v2-admin',
      storage: createJSONStorage(() => sessionStorage),
    }
  )
)

// ---------- System State Store ----------
interface SystemStore {
  state: SystemState
  academicYear: string
  quota: number
  activeJalur: JalurPendaftaran[]
  studentUploadEnabled: boolean
  waAutoEnabled: boolean
  verificationStart: string | null
  verificationEnd: string | null
  verificationHours: string
  verificationDailyQuota: number
  reRegistrationStart: string | null
  reRegistrationEnd: string | null
  reRegistrationHours: string
  setState: (state: SystemState) => void
  setAcademicYear: (year: string) => void
  setQuota: (quota: number) => void
  setActiveJalur: (jalur: JalurPendaftaran[]) => void
  setStudentUploadEnabled: (enabled: boolean) => void
  setWaAutoEnabled: (enabled: boolean) => void
  setVerificationSchedule: (
    start: string | null,
    end: string | null,
    hours?: string,
    dailyQuota?: number
  ) => void
  setReRegistrationDates: (start: string | null, end: string | null) => void
  setReRegistrationHours: (hours: string) => void
}

export const useSystemStore = create<SystemStore>()(
  persist(
    (set) => ({
      state: 'pendaftaran_dibuka',
      academicYear: '2027/2028',
      quota: 160,
      activeJalur: ['domisili', 'prestasi', 'afirmasi', 'mutasi'],
      studentUploadEnabled: true,
      waAutoEnabled: false,
      verificationStart: null,
      verificationEnd: null,
      verificationHours: '08.00 - 12.00 WITA',
      verificationDailyQuota: 0,
      reRegistrationStart: null,
      reRegistrationEnd: null,
      reRegistrationHours: '08.00 - 12.00 WITA',
      setState: (state) => set({ state }),
      setAcademicYear: (academicYear) => set({ academicYear }),
      setQuota: (quota) => set({ quota }),
      setActiveJalur: (activeJalur) => set({ activeJalur }),
      setStudentUploadEnabled: (studentUploadEnabled) => set({ studentUploadEnabled }),
      setWaAutoEnabled: (waAutoEnabled) => set({ waAutoEnabled }),
      setVerificationSchedule: (verificationStart, verificationEnd, hours, dailyQuota) =>
        set((prev) => ({
          verificationStart,
          verificationEnd,
          verificationHours: hours !== undefined ? hours : prev.verificationHours,
          verificationDailyQuota: dailyQuota !== undefined ? dailyQuota : prev.verificationDailyQuota,
        })),
      setReRegistrationDates: (reRegistrationStart, reRegistrationEnd) =>
        set({ reRegistrationStart, reRegistrationEnd }),
      setReRegistrationHours: (reRegistrationHours) => set({ reRegistrationHours }),
    }),
    { name: 'spmb-v2-system' }
  )
)

// ---------- Registration Wizard Store (tanpa login, tersimpan di browser) ----------
interface WizardStore {
  registration: Partial<Registration>
  uploadedDocs: Partial<Record<DokumenType, UploadedDokumenDraft>>
  lastRegistrationNumber: string | null
  currentStep: WizardStep
  completedSteps: WizardStep[]
  setStep: (step: WizardStep) => void
  markStepComplete: (step: WizardStep) => void
  updateRegistration: (data: Partial<Registration>) => void
  setUploadedDoc: (type: DokumenType, doc: UploadedDokumenDraft) => void
  removeUploadedDoc: (type: DokumenType) => void
  setLastRegistrationNumber: (regNo: string | null) => void
  reset: () => void
}

export const useWizardStore = create<WizardStore>()(
  persist(
    (set) => ({
      registration: {},
      uploadedDocs: {},
      lastRegistrationNumber: null,
      currentStep: 'data_diri',
      completedSteps: [],
      setStep: (step) => set({ currentStep: step }),
      markStepComplete: (step) =>
        set((state) => ({
          completedSteps: state.completedSteps.includes(step)
            ? state.completedSteps
            : [...state.completedSteps, step],
        })),
      updateRegistration: (data) =>
        set((state) => ({
          registration: { ...state.registration, ...data },
        })),
      setUploadedDoc: (type, doc) =>
        set((state) => ({
          uploadedDocs: { ...state.uploadedDocs, [type]: doc },
        })),
      removeUploadedDoc: (type) =>
        set((state) => {
          const next = { ...state.uploadedDocs }
          delete next[type]
          return { uploadedDocs: next }
        }),
      setLastRegistrationNumber: (lastRegistrationNumber) => set({ lastRegistrationNumber }),
      reset: () =>
        set({
          registration: {},
          uploadedDocs: {},
          currentStep: 'data_diri',
          completedSteps: [],
        }),
    }),
    { name: 'spmb-v2-wizard' }
  )
)
