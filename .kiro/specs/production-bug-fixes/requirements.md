# Requirements Document

## Introduction

This specification addresses the complete DynamoDB migration and production bug fixes for the song management system. It combines the DynamoDB migration requirements with critical production issue fixes for song uploads, display, search, and category filtering using DynamoDB as the primary database.

## Glossary

- **Song_Management_System**: Web application handling song uploads, storage, and retrieval using DynamoDB
- **Upload_Service**: Backend service for processing song and lyrics file uploads (admin-only)
- **Admin_User**: Authenticated user with administrative privileges
- **Song_Display_Service**: Components that retrieve and display song lists from DynamoDB
- **Search_Service**: System component enabling song search functionality using DynamoDB scan operations
- **Category_Filter_Service**: Component filtering songs by category with counts using DynamoDB GSI
- **DynamoDB_Service**: AWS NoSQL database service providing song and user data storage
- **Schema_Adapter**: Component that transforms data between legacy and DynamoDB formats
- **AWS_Lambda**: Serverless compute service that integrates with DynamoDB

## Requirements

### Requirement 1: Song Upload Functionality

**User Story:** As an admin user, I want to upload songs with audio files and lyrics images, so that I can share complete song content

#### Acceptance Criteria

1. WHEN an admin uploads both audio and lyrics files, THE Song_Management_System SHALL save both successfully to DynamoDB and S3
2. WHEN an admin uploads only lyrics, THE Song_Management_System SHALL save lyrics metadata to DynamoDB and provide feedback
3. IF upload fails, THEN THE Song_Management_System SHALL provide clear error messages and rollback DynamoDB changes
4. THE Song_Management_System SHALL validate admin permissions using DynamoDB user service before allowing uploads
5. THE Song_Management_System SHALL validate file formats and store files in S3 with metadata in DynamoDB

### Requirement 2: Song Display, Search, and Filter Management

**User Story:** As any user, I want to view, search, and filter songs efficiently, so that I can browse and find available content

#### Acceptance Criteria

1. THE Song_Display_Service SHALL retrieve songs from DynamoDB with pagination (10 initially, infinite scroll for more)
2. THE Song_Display_Service SHALL handle large datasets efficiently using DynamoDB scan and query operations (1000-2000 songs)
3. THE Song_Display_Service SHALL display song title, category, and upload date from DynamoDB items
4. THE Song_Display_Service SHALL show all songs by default using DynamoDB scan operation (All Categories selected)
5. THE Search_Service SHALL query DynamoDB using scan with filter expressions for matching songs across titles, descriptions, and categories
6. THE Search_Service SHALL return results within 2 seconds using optimized DynamoDB queries on admin and user pages
7. THE Category_Filter_Service SHALL display categories with accurate counts using DynamoDB category items: "Bhava Geete", "Janapada Geete", "Devara Naama", "Tatva Geete", "Desha Bhakti Geete", "Others"
8. THE Category_Filter_Service SHALL filter songs by selected category using DynamoDB GSI1-CategoryIndex or show all for "All Categories"
9. THE Song_Display_Service SHALL display appropriate messages for no songs or no search results from DynamoDB queries
10. THE Song_Display_Service SHALL handle DynamoDB errors gracefully and load within 3 seconds

### Requirement 3: Song Interaction and Playback

**User Story:** As any user, I want to view song details and play songs, so that I can enjoy the complete song experience

#### Acceptance Criteria

1. WHEN user clicks "View Song", THE Song_Display_Service SHALL show song details in mobile-friendly expandable format
2. THE Song_Display_Service SHALL display lyrics in view-only mode within the expanded view
3. THE Song_Display_Service SHALL provide options to play audio/video files or open YouTube links
4. THE Song_Display_Service SHALL allow collapsing the detailed view to return to song list
5. THE Song_Display_Service SHALL handle missing audio files or YouTube links gracefully

### Requirement 4: Admin Dashboard and Interface

**User Story:** As an admin user, I want accurate dashboard statistics and clean interface, so that I can effectively monitor the system

#### Acceptance Criteria

1. THE Song_Management_System SHALL display accurate counts for total songs, active songs, and total users using DynamoDB aggregation queries
2. THE Song_Management_System SHALL refresh statistics in real-time or near real-time using DynamoDB scan operations
3. THE Song_Management_System SHALL remove "Integration Tests" tab and maintain only essential admin tabs
4. THE Song_Management_System SHALL handle DynamoDB query errors gracefully with proper error messages

### Requirement 5: DynamoDB Migration and Cost Optimization

**User Story:** As a system administrator, I want to use DynamoDB with cost optimization, so that I can reduce operational costs and improve AWS integration

#### Acceptance Criteria

1. THE DynamoDB_Service SHALL create optimized table schema with proper partition and sort keys
2. THE DynamoDB_Service SHALL configure Global Secondary Indexes for efficient category and user queries
3. THE DynamoDB_Service SHALL leverage DynamoDB free tier limits (25GB storage, 25 RCU/WCU)
4. THE DynamoDB_Service SHALL implement CloudWatch monitoring and cost alerts
5. THE DynamoDB_Service SHALL provide fresh start deployment without data migration
6. THE DynamoDB_Service SHALL maintain API compatibility for frontend applications

