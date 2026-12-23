export * from '@/storage/database/shared/schema';

export const PERMISSIONS = {
  admin: {
    pages: ['*'],
    api: ['*'],
    features: {
      viewAllVisitors: true,
      manageUsers: true,
      manageRoles: true,
      manageLongTermVehicles: true,
      viewOperationLogs: true,
      manageBlacklist: true,
      approveAppointments: true,
      manageSettings: true,
    },
  },
  receptionist: {
    pages: [
      '/',
      '/receptionist',
      '/management/visitor-query',
      '/appointment',
      '/my-appointments',
      '/login',
    ],
    api: [
      '/api/appointments/pending',
      '/api/appointments/approve',
      '/api/appointments/reject',
      '/api/visitors/management-query',
      '/api/qr-pass',
      '/api/host-contacts',
      '/api/stats',
      '/api/auth/logout',
    ],
    features: {
      approveAppointments: true,
      rejectAppointments: true,
      viewVisitorHistory: true,
      issueQrPasses: true,
    },
  },
  security: {
    pages: [
      '/',
      '/security',
      '/security/scanner',
      '/security/appointments',
      '/security/check-in',
      '/security/check-out',
      '/security/long-term-vehicles',
      '/login',
    ],
    api: [
      '/api/visitors/search',
      '/api/visit-records',
      '/api/visit-records/checkout',
      '/api/visit-records/today',
      '/api/qr-pass/verify',
      '/api/security/appointments',
      '/api/long-term-vehicles',
      '/api/stats',
      '/api/auth/logout',
    ],
    features: {
      checkIn: true,
      checkOut: true,
      scanQrPass: true,
      manageLongTermVehicles: true,
      printVisitorPass: true,
      searchVisitor: true,
    },
  },
  employee: {
    pages: ['/', '/appointment', '/my-appointments', '/login'],
    api: ['/api/appointments', '/api/my-appointments', '/api/auth/logout'],
    features: {
      createAppointment: true,
      approveAppointment: false,
      viewOwnAppointments: true,
    },
  },
  visitor: {
    pages: ['/', '/public/appointment', '/public/status', '/public/pass', '/login'],
    api: ['/api/otp/send', '/api/otp/verify', '/api/visitors/register', '/api/auth/logout'],
    features: {
      createAppointmentByQR: true,
      viewOwnAppointments: true,
    },
  },
} as const;
