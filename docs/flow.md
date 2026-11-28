# System flow and architecture

## User flow

~~~mermaid
flowchart LR
  Login[Sign in] --> Role{Account role}
  Role -->|Staff| Staff[Register patient]
  Staff --> Appt[Schedule appointment]
  Appt --> Queue[Update clinic queue]
  Queue --> Pay[Record payment]
  Queue --> Stock[Adjust supply stock]
  Role -->|Doctor| Review[Review patient history]
  Review --> Exam[Save exam findings and prescription]
  Exam --> Followup[Set follow-up date]
  Role -->|Patient| View[View own appointment and visit notes]
~~~

## App architecture

~~~mermaid
flowchart LR
  Browser[Responsive PWA: HTML, CSS, JavaScript] -->|REST API, JSON| App[Node.js and Express container]
  App -->|SQL| DB[(PostgreSQL container)]
  DB --> Volume[(Docker named volume)]
~~~

## Data relationships

~~~mermaid
erDiagram
  USERS }o--o| PATIENTS : "patient login links to"
  PATIENTS ||--o{ APPOINTMENTS : books
  APPOINTMENTS ||--o| CONSULTATIONS : has
  PATIENTS ||--o{ PAYMENTS : makes
  INVENTORY {
    int id PK
    string item_name
    int stock
    int reorder_level
  }
  USERS {
    int id PK
    string email
    string role
    int patient_id FK
  }
  PATIENTS {
    int id PK
    string patient_no
    string full_name
    int age
  }
  APPOINTMENTS {
    int id PK
    int patient_id FK
    date appointment_date
    time appointment_time
    string status
  }
  CONSULTATIONS {
    int id PK
    int appointment_id FK
    string diagnosis
    string exam_notes
    string prescription
    date followup_date
  }
  PAYMENTS {
    int id PK
    int patient_id FK
    decimal amount
    string method
  }
~~~

## Access by role

| Role | Main access |
|---|---|
| Staff | Patient registration, appointments, queue, payments, inventory |
| Doctor | Patient records, queue updates, consultation notes |
| Patient | Own appointments and consultation notes |

This prototype uses sample records and is for classroom demonstration only.