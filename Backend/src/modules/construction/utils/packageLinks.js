/**
 * Where a package request's notifications send people: residential, commercial and
 * budget-friendly requests all live in the Construction apps.
 */

/** The customer's page for their booking: contractor, OTP and visit progress. */
export const customerVisitLink = (request, id = request?._id) => `/construction/site-visits/${id}`;

/** The customer's page for the contract/quote they are asked to accept. */
export const customerQuoteLink = (request, id = request?._id) => `/construction/quotations/visit/${id}`;

/** The customer's page for the project a confirmed contract turns into. */
export const customerProjectLink = (request, projectId) => `/construction/projects/${projectId}`;

/** The office's work queue for this request. */
export const adminRequestsLink = (request) => {
  const segment = request?.package?.segment;
  if (segment === 'budget_service') return '/admin/construction/budget-friendly/requests';
  return `/admin/construction/end-to-end/${segment === 'commercial' ? 'commercial' : 'residential'}/requests`;
};

/** Customer-side base path of a project. */
export const customerProjectBase = (project) => `/construction/projects/${project._id}`;
