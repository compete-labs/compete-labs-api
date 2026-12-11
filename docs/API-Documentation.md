# Cobalt Protocol API Documentation

Welcome to the **Cobalt Protocol API** documentation. This API is built with **NestJS**, secured with **Helmet** and **JWT Bearer authentication** (utilizing Web3 wallet cryptographic signatures / SIWE), validated via **class-validator**, and documented with **Swagger / OpenAPI**.

---

## 1. Base URL & Environment

- **Base URL (Local Development):** `http://localhost:3001/api/v1`
- **Global API Prefix:** `/api/v1`
- **Interactive Swagger UI:** Available at `http://localhost:3001/api/v1/docs` (when enabled in environment configuration).

---

## 2. Standard Response & Error Handling

All successful API responses adhere to the standard `ApiResponse` interface:

```json
{
  "data": { ... },
  "message": "Operation successful description",
  "errors": null
}
```

### Error Response Format (HTTP 4xx / 5xx)
```json
{
  "data": null,
  "message": "Validation failed / Error description",
  "errors": ["detailed error messages or null"]
}
```

---

## 3. Authentication & Authorization

Cobalt Protocol uses **Web3 Wallet-Only Authentication**:
1. **Request Nonce**: Call `POST /api/v1/auth/nonce` with your Ethereum wallet address. The server returns a cryptographic nonce tied to your user entity.
2. **Verify Signature**: Sign the nonce message with your Web3 wallet (e.g. MetaMask) and send the signature to `POST /api/v1/auth/verify/nonce`.
3. **JWT Bearer Token**: Upon successful signature verification, the API returns a JWT access token and user profile. Include this token in the `Authorization` header for protected endpoints:
   ```http
   Authorization: Bearer <your_jwt_token>
   ```

---

## 4. Endpoints Reference

### 4.1 Authentication (`/auth`)

| Method | Endpoint | Auth Required | Description |
|---|---|---|---|
| `POST` | `/auth/nonce` | No | Generate an authentication nonce for a wallet address. |
| `POST` | `/auth/verify/nonce` | No | Verify wallet signature against nonce and return JWT access token. |
| `GET` | `/auth/me` | Yes (`Bearer`) | Get current authenticated user profile with roles, skills, social media, and organization. |

---

### 4.2 Competitions (`/competitions`)

| Method | Endpoint | Auth Required | Description |
|---|---|---|---|
| `GET` | `/competitions` | No | Get list of all active/published competitions. |
| `GET` | `/competitions/organization` | Yes (`Bearer`) | Get list of competitions organized by the authenticated organizer. |
| `GET` | `/competitions/listing-token-prize` | No | Get listing token prizes available for competitions. |
| `GET` | `/competitions/:id/my-team` | Yes (`Bearer`) | Get authenticated user's team for a specific competition. |
| `GET` | `/competitions/:id/token-prize` | No | Get token prize details for a specific competition. |
| `GET` | `/competitions/:id/signature-certificate-participant/:teamId` | No | Get participant certificate signature for a team. |
| `GET` | `/competitions/:id/signature-certificate-winner/:winnerId` | No | Get winner certificate signature. |
| `GET` | `/competitions/:id/signature-certificate-winner` | No | Get all winner certificate signatures for a competition. |
| `GET` | `/competitions/:id/participant-winners` | No | Get participant winners for a competition. |
| `GET` | `/competitions/:id/certificate-participant-winner-minted` | Yes (`Bearer`) | Get winner minted certificates for authenticated user by competition ID. |
| `GET` | `/competitions/:id` | No | Get detailed competition information by ID. |


---

### 4.3 Price Competitions (`/price-competitions`)

| Method | Endpoint | Auth Required | Description |
|---|---|---|---|
| `GET` | `/price-competitions/:id` | No | Get price competition tier information by ID or fee ID. |

---

### 4.4 Teams (`/teams`)

| Method | Endpoint | Auth Required | Description |
|---|---|---|---|
| `GET` | `/teams/competition/:competitionId` | No | Get filtered teams for a specific competition. |
| `GET` | `/teams/competition/:competitionId/all` | No | Get all teams participating in a competition. |
| `GET` | `/teams/:teamId/competition` | No | Get competition info associated with a team. |
| `GET` | `/teams/:teamId/members` | No | Get list of members belonging to a team. |
| `GET` | `/teams/:teamId` | No | Get team details by team ID. |
| `POST` | `/teams/:teamId/invites/:inviteId/accept` | Yes (`Bearer`) | Accept a team invitation. |
| `PATCH` | `/teams/:teamId` | Yes (`Bearer`) | Update team details (name, description, visibility, etc.). |
| `POST` | `/teams/:teamId/request-join` | Yes (`Bearer`) | Submit a request to join a public team. |
| `GET` | `/teams/:teamId/requests` | Yes (`Bearer`) | Get join requests for a team (team leader only). |
| `PATCH` | `/teams/:teamId/requests/:requestId/accept` | Yes (`Bearer`) | Accept a user's request to join the team. |
| `PATCH` | `/teams/:teamId/requests/:requestId/reject` | Yes (`Bearer`) | Reject a user's request to join the team. |

---

### 4.5 Certificates (`/certificate`)

| Method | Endpoint | Auth Required | Description |
|---|---|---|---|
| `GET` | `/certificate/team/:teamId/participant-minted` | No | Get participant minted certificates by team ID. |
| `GET` | `/certificate/participant-minted` | Yes (`Bearer`) | Get authenticated user's participant minted certificates. |

---

### 4.6 Signatures & Smart Contract Verification (`/signature-*`)

| Method | Endpoint | Auth Required | Description |
|---|---|---|---|
| `POST` | `/signature-set-winner` | Yes (`Bearer`) | Generate or record cryptographic signature for setting competition winners. |
| `POST` | `/signature-create-competition` | Yes (`Bearer`) | Generate signature for on-chain competition creation. |
| `POST` | `/signature-team-payment` | Yes (`Bearer`) | Record or generate team payment signature. |
| `POST` | `/:competition_id/signature-team-payment` | Yes (`Bearer`) | Record team payment signature for a specific competition. |

---

### 4.7 Chain / Web3 Module (`/chain`)

The chain module handles interactions with smart contracts and on-chain syncing (Chain ID `968`, Bohr RPC):
- **Auth & Profile**: `/chain/auth/nonce`, `/chain/auth/verify/nonce`, `/chain/auth/me`, `/chain/profile/me`, `/chain/profile/organization`.
- **Competitions & Teams**: Competitions listing, joining teams on-chain, team submissions (`POST /chain/teams/:team_id/submission`), draft submissions (`POST /chain/teams/:team_id/draft-submission`), member requests, acceptance/rejections, and participant certificate minting verification.

---

### 4.8 Dashboard (`/dashboard`)

| Method | Endpoint | Auth Required | Description |
|---|---|---|---|
| `GET` | `/dashboard` | Yes (`Bearer`) | Get platform dashboard statistics, metrics, and summary data. |

---

## 5. DTO Schemas & Request Payloads

### RequestNonceDto
```json
{
  "walletAddress": "0x742d35cc6634c0532925a3b844bc454e4438f44e"
}
```

### VerifySignatureDto
```json
{
  "walletAddress": "0x742d35cc6634c0532925a3b844bc454e4438f44e",
  "signature": "0x1234..."
}
```

---

## 6. Running & Testing

- **Start Development Server:** `npm run start:dev`
- **Run Unit Tests:** `npm run test`
- **Run E2E Tests:** `npm run test:e2e`
- **Prisma Studio:** `npm run prisma:studio`
