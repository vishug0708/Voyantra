const STORAGE_PREFIX = 'voyantra_pkg_custom_v1';

export const buildCustomizationStorageKey = (packageId) => {
  return `${STORAGE_PREFIX}:${String(packageId || '').trim()}`;
};

export const loadPackageCustomization = (packageId) => {
  if (!packageId) return null;
  try {
    const raw = sessionStorage.getItem(buildCustomizationStorageKey(packageId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.packageId !== String(packageId)) return null;
    return parsed;
  } catch {
    return null;
  }
};

export const savePackageCustomization = (packageId, state) => {
  if (!packageId) return;
  try {
    // Store only non-sensitive trip customization state (never payment/documents)
    const safePayload = {
      packageId: String(packageId),
      destination: state.destination,
      travelDate: state.travelDate,
      adults: state.adults,
      children: state.children,
      childAges: state.childAges || [],
      tripStyle: state.tripStyle,
      selectedRooms: state.selectedRooms || {},
      selectedVehicleId: state.selectedVehicleId || 'ac-sedan',
      selectedActivitiesByDay: state.selectedActivitiesByDay || {},
      timingRequestsByDay: state.timingRequestsByDay || {},
      specialRequestsByDay: state.specialRequestsByDay || {},
      couponCode: state.couponCode || '',
      updatedAt: Date.now(),
    };
    sessionStorage.setItem(buildCustomizationStorageKey(packageId), JSON.stringify(safePayload));
  } catch {
    // Ignore storage quota errors
  }
};

export const clearPackageCustomization = (packageId) => {
  if (!packageId) return;
  try {
    sessionStorage.removeItem(buildCustomizationStorageKey(packageId));
  } catch {
    // Ignore
  }
};
