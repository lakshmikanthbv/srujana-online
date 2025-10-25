# Srujana Online Platform - Design Document

## Overview

Srujana Online is designed as a comprehensive, mobile-first music learning platform that supports multiple content types and user roles. The architecture follows modern web development best practices with serverless deployment on AWS, providing scalability, reliability, and cost-effectiveness while maintaining simplicity for content management.

## Architecture

### System Architecture

```mermaid
graph TB
    subgraph "Client Layer"
        A[React Web App] --> B[Authentication Context]
        A --> C[Music Player Context]
        A --> D[API Service Layer]
        A --> E[Admin Interface]
    end
    
    subgraph "API Layer"
        F[AWS Lambda Functions] --> G[Authentication Middleware]
        F --> H[Route Controllers]
        H --> I[User Controller]
        H --> J[Song Controller]
        H --> K[Admin Controller]
        H --> L[Lyrics Controller]
    end
    
    subgraph "Services Layer"
        M[File Upload Service] --> N[AWS S3 Storage]
        O[YouTube Integration Service] --> P[YouTube API]
        Q[Content Validation Service]
        R[Auto-Save Service]
    end
    
    subgraph "Data Layer"
        S[MongoDB Atlas] --> T[User Collection]
        S --> U[Song Collection]
        S --> V[LyricsUpload Collection]
    end
    
    D --> F
    I --> S
    J --> S
    K --> S
    L --> S
    M --> N
    N --> W[CloudFront CDN]
```

### Technology Stack

**Frontend:**
- React 18 with TypeScript for type safety and modern development
- Tailwind CSS for responsive, mobile-first styling
- React Router for client-side navigation
- Context API for global state management
- Axios for API communication with interceptors

**Backend:**
- Node.js with Express.js framework wrapped for AWS Lambda
- TypeScript for development consistency across frontend and backend
- JWT for stateless authentication
- bcrypt for secure password hashing
- Mongoose for MongoDB integration with validation
- Multer for multipart file upload handling
- AWS SDK for S3 integration and file management

**Database:**
- MongoDB Atlas for document storage with automatic scaling
- Collections: Users, Songs, LyricsUploads
- Text search indexes for song and lyrics discovery
- Optimized queries with proper indexing

**File Storage:**
- AWS S3 for secure file storage (audio, video, images)
- Presigned URLs for secure file access
- Automatic file cleanup for rejected uploads
- CloudFront CDN for global content delivery

**Deployment:**
- Frontend: Static hosting on AWS S3 with CloudFront
- Backend: AWS Lambda functions with API Gateway
- Database: MongoDB Atlas (managed service)
- Infrastructure: AWS CloudFormation for reproducible deployments

## Components and Interfaces

### Frontend Components

#### Core Application Components
```typescript
// Main App Component
interface AppProps {}

// Authentication Components
interface LoginFormProps {
  onLogin: (credentials: LoginCredentials) => void;
}

interface RegisterFormProps {
  onRegister: (userData: RegisterData) => void;
}

// Music Discovery Components
interface SongListProps {
  songs: Song[];
  onSongSelect: (song: Song) => void;
  category?: string;
  searchTerm?: string;
}

interface SongCardProps {
  song: Song;
  onPlay: (song: Song) => void;
  onFavorite: (songId: string) => void;
  isFavorite: boolean;
}

interface AudioPlayerProps {
  song: Song | null;
  isPlaying: boolean;
  onPlayPause: () => void;
}
```

#### Enhanced Admin Components
```typescript
// Enhanced Add Song Form
interface AddSongFormProps {
  initialData?: Partial<SongData>;
  onSave: (data: SongData) => Promise<void>;
  onDraftSave: (data: Partial<SongData>) => void;
  onPreview: (data: SongData) => void;
}

interface SongData {
  title: string;
  category: 'Bhava Geete' | 'Janapada Geete' | 'Devara Naama' | 'Tatva Geete' | 'Desha Bhakti Geete' | 'Others';
  description?: string;
  tags: string[];
  songFile?: File;
  youtubeUrl?: string;
  lyricsFile?: File;
  thumbnailFile?: File;
  lastUpdatedDate: Date;
}

// File Upload Components
interface FileUploadProps {
  acceptedTypes: string[];
  maxSize: number;
  onUpload: (file: File) => void;
  onProgress: (progress: number) => void;
  onError: (error: string) => void;
  preview?: boolean;
}

// YouTube Integration
interface YouTubeInputProps {
  value?: string;
  onChange: (url: string) => void;
  onValidate: (isValid: boolean, metadata?: YouTubeMetadata) => void;
}

interface YouTubeMetadata {
  title: string;
  thumbnail: string;
  duration: number;
  channelName: string;
}
```

#### Lyrics Management Components
```typescript
// Lyrics Upload Interface
interface LyricsUploadProps {
  songTitle?: string;
  onUploadComplete: (upload: LyricsUpload) => void;
}

// Lyrics Viewer with Language Support
interface LyricsViewerProps {
  lyricsImages: {
    english?: string;
    kannada?: string;
  };
  fallbackLyrics: string;
  allowLanguageSwitch: boolean;
}

// Admin Approval Interface
interface LyricsApprovalProps {
  uploads: LyricsUpload[];
  onApprove: (uploadId: string, approved: boolean, reason?: string) => void;
}
```

### Backend API Interfaces

#### Enhanced Song Management
```typescript
// POST /api/admin/songs/enhanced
interface CreateSongRequest {
  title: string;
  category: string;
  description?: string;
  tags: string[];
  youtubeUrl?: string;
  // Files handled via multipart/form-data
}

interface CreateSongResponse {
  success: boolean;
  data: {
    song: EnhancedSong;
    uploadUrls?: {
      songFile?: string;
      lyricsFile?: string;
      thumbnailFile?: string;
    };
  };
}

// GET /api/songs/search
interface SearchSongsQuery {
  query: string;
  category?: string;
  includeWithoutAudio?: boolean;
}

interface SearchSongsResponse {
  success: boolean;
  results: Array<{
    song: Song;
    matchType: 'title' | 'description' | 'tags' | 'lyrics';
    relevanceScore: number;
  }>;
}
```

#### Lyrics Upload System
```typescript
// POST /api/lyrics/upload
interface UploadLyricsRequest {
  file: File; // multipart/form-data
  songTitle: string;
  language: 'english' | 'kannada';
  isReplacement?: boolean;
}

interface UploadLyricsResponse {
  success: boolean;
  upload: LyricsUpload;
  message: string;
  requiresApproval: boolean;
}

// PUT /api/admin/lyrics-uploads/:uploadId/approve
interface ApproveLyricsRequest {
  approved: boolean;
  rejectionReason?: string;
}
```

#### File Upload Services
```typescript
interface FileUploadService {
  uploadSongFile(file: File, songId: string): Promise<UploadResult>;
  uploadLyricsFile(file: File, songId: string): Promise<UploadResult>;
  uploadThumbnailFile(file: File, songId: string): Promise<UploadResult>;
  validateFile(file: File, type: FileType): ValidationResult;
}

interface UploadResult {
  success: boolean;
  url?: string;
  error?: string;
  metadata?: FileMetadata;
}
```

## Data Models

### Enhanced Song Model
```typescript
interface EnhancedSong {
  _id: string;
  title: string;
  category: 'Bhava Geete' | 'Janapada Geete' | 'Devara Naama' | 'Tatva Geete' | 'Desha Bhakti Geete' | 'Others';
  description?: string;
  tags: string[];
  
  // Content options (at least one required)
  songFileUrl?: string;
  youtubeUrl?: string;
  lyricsImages: {
    english?: string;
    kannada?: string;
  };
  
  // Optional thumbnail
  thumbnailUrl?: string;
  
  // Metadata
  lastUpdatedDate: Date;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
  isActive: boolean;
  
  // File metadata
  songFileMetadata?: FileMetadata;
  lyricsFileMetadata?: FileMetadata;
  thumbnailFileMetadata?: FileMetadata;
  youtubeMetadata?: YouTubeMetadata;
}
```

### User Model
```typescript
interface User {
  _id: string;
  name: string;
  email: string;
  password: string; // hashed with bcrypt
  role: 'student' | 'admin';
  favorites: string[]; // song IDs
  createdAt: Date;
  updatedAt: Date;
}
```

### Lyrics Upload Model
```typescript
interface LyricsUpload {
  _id: string;
  songTitle: string; // English song name - common identifier
  language: 'english' | 'kannada';
  uploadedBy: string; // user ID
  fileName: string;
  s3Key: string;
  s3Url: string;
  fileSize: number;
  mimeType: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string; // admin user ID
  reviewedAt?: Date;
  rejectionReason?: string;
  isReplacement: boolean;
  replacedLyricsId?: string;
  createdAt: Date;
  updatedAt: Date;
}
```

### File Metadata Model
```typescript
interface FileMetadata {
  originalName: string;
  size: number;
  mimeType: string;
  duration?: number; // for audio/video files
  dimensions?: {
    width: number;
    height: number;
  }; // for image files
  uploadedAt: Date;
}
```

## User Interface Design

### Mobile-First Design Principles

1. **Touch-Optimized Interface**
   - Minimum 44px touch targets
   - Swipe gestures for navigation
   - Touch-friendly audio controls
   - Optimized keyboard inputs

2. **Responsive Layout System**
   ```css
   /* Tailwind CSS breakpoints */
   sm: 640px   /* Small devices */
   md: 768px   /* Medium devices */
   lg: 1024px  /* Large devices */
   xl: 1280px  /* Extra large devices */
   ```

3. **Progressive Enhancement**
   - Core functionality works on all devices
   - Enhanced features for capable browsers
   - Offline functionality with service workers
   - PWA capabilities for app-like experience

### Enhanced Admin Interface

The admin interface provides comprehensive content management:

1. **Dashboard Overview**
   - Song statistics and recent activity
   - Pending lyrics approvals
   - User management summary
   - System health indicators

2. **Enhanced Song Creation**
   - Multi-step form with validation
   - File upload with progress tracking
   - YouTube integration with metadata preview
   - Content requirement validation
   - Draft saving and auto-save functionality

3. **Lyrics Management**
   - Approval queue with preview capabilities
   - Batch operations for efficiency
   - Language-specific organization
   - Replacement workflow for updates

## Error Handling and Validation

### Frontend Validation
```typescript
interface ValidationError {
  field: string;
  message: string;
  type: 'required' | 'format' | 'size' | 'duplicate' | 'network';
}

class FormValidator {
  static validateSongForm(data: SongData): ValidationError[] {
    const errors: ValidationError[] = [];
    
    // Content requirement validation
    if (!data.songFile && !data.youtubeUrl && !data.lyricsFile) {
      errors.push({
        field: 'content',
        message: 'At least one content type is required (Song File, YouTube URL, or Lyrics)',
        type: 'required'
      });
    }
    
    return errors;
  }
}
```

### Backend Error Handling
```typescript
class ApiError extends Error {
  constructor(
    public message: string,
    public statusCode: number,
    public code: string
  ) {
    super(message);
  }
}

const errorHandler = (error: Error, req: Request, res: Response, next: NextFunction) => {
  if (error instanceof ApiError) {
    return res.status(error.statusCode).json({
      success: false,
      error: {
        message: error.message,
        code: error.code
      }
    });
  }
  
  // Log unexpected errors
  console.error('Unexpected error:', error);
  
  return res.status(500).json({
    success: false,
    error: {
      message: 'Internal server error',
      code: 'INTERNAL_ERROR'
    }
  });
};
```

## Security Implementation

### Authentication Security
```typescript
// JWT Configuration
const jwtConfig = {
  secret: process.env.JWT_SECRET,
  expiresIn: '24h',
  algorithm: 'HS256'
};

// Password Security
const hashPassword = async (password: string): Promise<string> => {
  return bcrypt.hash(password, 12);
};

// Rate Limiting
const rateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: 'Too many requests from this IP'
});
```

### File Upload Security
```typescript
interface FileValidation {
  validateImageFile(file: Express.Multer.File): {
    isValid: boolean;
    error?: string;
  };
  validateAudioFile(file: Express.Multer.File): {
    isValid: boolean;
    error?: string;
  };
  validateFileSize(size: number, maxSize: number): boolean;
}

const fileValidator: FileValidation = {
  validateImageFile(file) {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    const maxSize = 10 * 1024 * 1024; // 10MB
    
    if (!allowedTypes.includes(file.mimetype)) {
      return { isValid: false, error: 'Invalid file type' };
    }
    
    if (file.size > maxSize) {
      return { isValid: false, error: 'File too large' };
    }
    
    return { isValid: true };
  }
};
```

## Performance Optimization

### Frontend Performance
1. **Code Splitting**
   ```typescript
   const AdminPanel = lazy(() => import('./components/Admin/AdminPanel'));
   const SongDetail = lazy(() => import('./components/Music/SongDetail'));
   ```

2. **Image Optimization**
   - Lazy loading for song thumbnails
   - WebP format with fallbacks
   - Responsive image sizes

3. **Caching Strategy**
   - Service worker for offline functionality
   - Local storage for user preferences
   - API response caching

### Backend Performance
1. **Database Optimization**
   ```javascript
   // MongoDB Indexes
   db.songs.createIndex({ title: "text", description: "text", tags: "text" });
   db.songs.createIndex({ category: 1, isActive: 1 });
   db.songs.createIndex({ createdAt: -1 });
   db.users.createIndex({ email: 1 }, { unique: true });
   ```

2. **Lambda Optimization**
   - Connection pooling for MongoDB
   - Warm-up strategies for cold starts
   - Memory and timeout optimization

3. **S3 and CloudFront**
   - Optimized file organization
   - Cache headers for static content
   - Compression for text-based files

## Deployment Architecture

### AWS Infrastructure
```yaml
# CloudFormation Template Structure
Resources:
  # S3 Buckets
  StaticWebsiteBucket:
    Type: AWS::S3::Bucket
    Properties:
      WebsiteConfiguration:
        IndexDocument: index.html
        ErrorDocument: error.html
  
  FileStorageBucket:
    Type: AWS::S3::Bucket
    Properties:
      CorsConfiguration:
        CorsRules:
          - AllowedMethods: [GET, PUT, POST, DELETE]
            AllowedOrigins: ['*']
            AllowedHeaders: ['*']
  
  # Lambda Functions
  ApiLambdaFunction:
    Type: AWS::Lambda::Function
    Properties:
      Runtime: nodejs18.x
      Handler: lambda.handler
      Environment:
        Variables:
          MONGODB_URI: !Ref MongoDBConnectionString
          JWT_SECRET: !Ref JWTSecret
  
  # API Gateway
  ApiGateway:
    Type: AWS::ApiGateway::RestApi
    Properties:
      Name: SrujanaOnlineAPI
  
  # CloudFront Distribution
  CloudFrontDistribution:
    Type: AWS::CloudFront::Distribution
    Properties:
      DistributionConfig:
        Origins:
          - DomainName: !GetAtt StaticWebsiteBucket.DomainName
            Id: S3Origin
            S3OriginConfig:
              OriginAccessIdentity: !Ref OriginAccessIdentity
```

### Environment Configuration
```typescript
interface Config {
  NODE_ENV: 'development' | 'staging' | 'production';
  PORT: number;
  MONGODB_URI: string;
  JWT_SECRET: string;
  CORS_ORIGIN: string;
  AWS_REGION: string;
  AWS_ACCESS_KEY_ID: string;
  AWS_SECRET_ACCESS_KEY: string;
  S3_BUCKET_NAME: string;
  S3_LYRICS_PREFIX: string;
  YOUTUBE_API_KEY?: string;
}
```

This comprehensive design provides a solid foundation for the Srujana Online Platform, supporting all required functionality while maintaining scalability, security, and user experience across all devices and use cases.