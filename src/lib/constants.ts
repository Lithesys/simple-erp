/** Numeric precision used by quantity columns throughout the app. */
export const MAX_DECIMAL_PLACES = 3;
export const DECIMAL_SCALE = 10 ** MAX_DECIMAL_PLACES;
export const DECIMAL_INPUT_STEP = 1 / DECIMAL_SCALE;

/** Date and chart bounds shared by reporting views. */
export const MILLISECONDS_PER_DAY = 86_400_000;
export const SALES_ANALYSIS_MAX_RANGE_DAYS = 365;
export const DAILY_ANALYSIS_MAX_POINTS = SALES_ANALYSIS_MAX_RANGE_DAYS + 1;
export const PRODUCT_ANALYSIS_MAX_DATE_POINTS = 3_661;
