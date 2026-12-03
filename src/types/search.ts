import type { Collaboration, Person } from './collaboration.js'
import type { Customer } from './customer.js'
import type { Organization } from './organization.js'

/** A suggestion of `client.search`: the uuid of what was found, and the text that names it — an email for a person, a name for a hub or an organization */
export interface SearchMatch {
  id: string
  label: string
}

/** A customer as `client.search.customersDetailed()` answers it: a `Customer` without its alerts, which this answer does not carry */
export type CustomerMatch = Omit<Customer, 'alert'>

/** A person on one end of a link that `client.search.collaboratorsDetailed()` found — a `Person` without the links they hold */
export type MatchedPerson = Omit<Person, 'collaborations'>

/** A link that `client.search.collaboratorsDetailed()` found: the people on both ends and the organization come whole */
export interface CollaborationMatch extends Omit<Collaboration, 'collaborator' | 'manager' | 'organization'> {
  /** `false` once the link is closed */
  isAvailable: boolean
  collaborator: MatchedPerson | null
  manager: MatchedPerson | null
  organization: Organization
}
