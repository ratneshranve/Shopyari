/**
 * Where a package request's notifications send people. Residential, commercial and
 * budget-friendly requests live in the Construction apps; an AMC request is booked
 * through the same engine but followed in the AMC app, so the same event has to
 * land on a different page depending on the request's segment.
 */
const isAmc = (request) => request?.package?.segment === 'amc';

/** The customer's page for their booking: contractor, OTP and visit progress. */
export const customerVisitLink = (request, id = request?._id) => (
  isAmc(request) ? `/amc/visits/${id}` : `/construction/site-visits/${id}`
);

/** The customer's page for the contract/quote they are asked to accept. */
export const customerQuoteLink = (request, id = request?._id) => (
  isAmc(request) ? `/amc/quotes/${id}` : `/construction/quotations/visit/${id}`
);

/** The customer's page for the project a confirmed contract turns into. */
export const customerProjectLink = (request, projectId) => (
  isAmc(request) ? `/amc/projects/${projectId}` : `/construction/projects/${projectId}`
);

/** The office's work queue for this request. */
export const adminRequestsLink = (request) => {
  const segment = request?.package?.segment;
  if (segment === 'amc') return '/admin/amc/requests';
  if (segment === 'budget_service') return '/admin/construction/budget-friendly/requests';
  return `/admin/construction/end-to-end/${segment === 'commercial' ? 'commercial' : 'residential'}/requests`;
};

/** Customer-side base path of a project: AMC projects are followed in the AMC app. */
export const customerProjectBase = (project) => (
  project?.segment === 'amc' ? `/amc/projects/${project._id}` : `/construction/projects/${project._id}`
);
