/* CURIOID_PAGES_FUNCTION_DISCOVERY_MARKER_V1
 * The production build replaces this safe pass-through with release-bound
 * security middleware generated from the final edge-security-policy.json.
 */
export async function onRequest(context) {
  return context.next();
}
