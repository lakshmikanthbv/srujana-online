# Srujana Online - Simplified Music Learning Platform

A clean, mobile-first music learning platform for students of Srujana Sangeetha Samuha. This simplified version focuses on core functionality with minimal complexity while maintaining essential features for music education.

## 🎯 Features

- **User Authentication**: Secure registration and login system
- **Music Library**: Browse songs by category (Classical, Folk, Devotional)
- **Search & Filter**: Find songs by title or artist
- **Audio Player**: Built-in player with basic controls
- **Favorites**: Save and manage favorite songs
- **Mobile-First**: Responsive design optimized for mobile devices
- **Admin Panel**: Simple content management for administrators

## 🛠 Technology Stack

**Frontend:**
- React 18 with TypeScript
- Vite for fast development and building
- Tailwind CSS for styling
- React Router for navigation
- Axios for API communication

**Backend:**
- Node.js with Express.js
- TypeScript for type safety
- AWS DynamoDB for database
- JWT for authentication
- bcrypt for password hashing

## 🚀 Quick Start

### Prerequisites
- Node.js 18+ 
- AWS Account (for DynamoDB and file storage)
- yarn (recommended) or npm

### Automated Setup (Recommended)

1. **Clone the repository:**
   ```bash
   git clone <repository-url>
   cd SrujanaOnline
   ```

2. **Run the setup script:**
   ```bash
   ./scripts/setup-project.sh
   ```

   This script will:
   - Install all dependencies
   - Create environment files
   - Check system requirements
   - Guide you through AWS setup

3. **Configure AWS (for lyrics upload feature):**
   ```bash
   ./scripts/setup-aws.sh
   ```

4. **Start development servers:**
   ```bash
   yarn dev
   ```

   Visit http://localhost:3000 to see the application!

### Manual Setup

If you prefer manual setup:

1. **Install dependencies:**
   ```bash
   yarn install:all
   ```

2. **Set up environment files:**
   ```bash
   # Quick setup (recommended)
   ./setup-env.sh
   
   # Or manually copy example files
   cp backend/.env.example backend/.env.local
   cp frontend/.env.example frontend/.env.local
   
   # Edit backend/.env.local with your actual values
   # Edit frontend/.env.local if needed
   ```

3. **Configure AWS credentials:**
   ```bash
   # Option 1: Use AWS CLI (recommended)
   aws configure
   
   # Option 2: Set environment variables in backend/.env
   # AWS_ACCESS_KEY_ID=your_access_key
   # AWS_SECRET_ACCESS_KEY=your_secret_key
   ```

4. **Test your setup:**
   ```bash
   cd backend && yarn test:s3  # Test AWS configuration
   yarn dev                    # Start development servers
   ```

### Environment Configuration

The application uses multiple environment files for different stages:

**Backend Environment Files:**
- `.env.local` - Local development environment (git-ignored)
- `.env.example` - Template for new environments
- `.env.staging` - Staging environment settings
- `.env.production.template` - Production template (secrets from AWS Parameter Store)

**Frontend Environment Files:**
- `.env.local` - Local development environment (git-ignored)
- `.env.example` - Template for new environments
- `.env.production` - Production settings (API URLs only, no secrets)

**Key Environment Variables:**

Backend (`.env.local`):
```env
NODE_ENV=development
PORT=5000
AWS_REGION=ap-south-1
JWT_SECRET=your-super-secret-jwt-key-change-in-production
CORS_ORIGIN=http://localhost:3000

# AWS Configuration (for DynamoDB and file storage)
S3_BUCKET_NAME=srujana-online-lyrics-dev
# AWS_ACCESS_KEY_ID=  # Leave empty to use AWS CLI credentials
# AWS_SECRET_ACCESS_KEY=  # Leave empty to use AWS CLI credentials
```

Frontend (`.env.local`):
```env
VITE_API_BASE_URL=http://localhost:5000/api
VITE_APP_NAME=Srujana Online
VITE_APP_VERSION=1.0.0
```

## 📁 Project Structure

```
SrujanaOnline/
├── frontend/                 # React frontend application
│   ├── src/
│   │   ├── components/       # Reusable UI components
│   │   ├── pages/           # Page components
│   │   ├── contexts/        # React contexts
│   │   ├── services/        # API services
│   │   ├── types/           # TypeScript type definitions
│   │   └── utils/           # Utility functions
│   ├── public/              # Static assets
│   └── dist/                # Build output
├── backend/                 # Node.js backend API
│   ├── src/
│   │   ├── controllers/     # Route controllers
│   │   ├── models/          # Database models
│   │   ├── middleware/      # Express middleware
│   │   ├── routes/          # API routes
│   │   ├── services/        # Business logic
│   │   └── utils/           # Utility functions
│   └── dist/                # Compiled JavaScript
└── .kiro/specs/             # Project specifications
```

## 🔧 Development

### Frontend Development
```bash
cd frontend
yarn dev          # Start development server
yarn build        # Build for production
yarn preview      # Preview production build
```

### Backend Development
```bash
cd backend
yarn dev          # Start with nodemon
yarn build        # Compile TypeScript
yarn start        # Start production server
```

### Testing
```bash
# Frontend tests
cd frontend && yarn test

# Backend tests
cd backend && yarn test
```

## 📱 Mobile Optimization

- **Responsive Design**: Mobile-first approach with Tailwind CSS
- **Touch-Friendly**: 44px minimum touch targets
- **Performance**: Optimized bundle size and loading times
- **PWA Ready**: Service worker and manifest for offline functionality

## 🔐 Security Features

- Password hashing with bcrypt
- JWT token authentication
- Input validation and sanitization
- CORS configuration
- Rate limiting on authentication endpoints
- Helmet.js for security headers

## 🚀 Deployment

SrujanaOnline uses **AWS CDK** for infrastructure deployment, providing reliable, type-safe, and maintainable deployments to AWS.

For detailed deployment instructions, see [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md).

### Quick CDK Deployment

```bash
# 1. Navigate to CDK directory
cd cdk

# 2. Install dependencies
yarn install

# 3. Configure environment variables
cp .env.example .env
# Edit .env with your MongoDB URI and JWT secret

# 4. Deploy infrastructure
./scripts/deploy.sh
```

### CDK Architecture

**Infrastructure:**
- **Backend**: AWS Lambda + API Gateway + DynamoDB + S3 (for file storage)
- **Frontend**: S3 Static Hosting + CloudFront CDN
- **Region**: ap-south-1 (Mumbai)
- **Database**: AWS DynamoDB (managed NoSQL)

**Key Benefits:**
- Type-safe infrastructure as code
- Automatic dependency management
- Built-in rollback capabilities
- Comprehensive error handling

### Production Checklist
- [ ] CDK environment configured (.env file)
- [ ] AWS credentials set up (`aws configure`)
- [ ] DynamoDB tables created and tested
- [ ] CDK bootstrap completed (`cdk bootstrap`)
- [ ] Domain names configured (optional)
- [ ] Monitoring dashboards set up

## 📚 API Documentation

### Authentication
- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login

### Songs
- `GET /api/songs` - Get all songs (with filtering)
- `GET /api/songs/:id` - Get single song
- `POST /api/songs` - Create song (admin only)
- `PUT /api/songs/:id` - Update song (admin only)
- `DELETE /api/songs/:id` - Delete song (admin only)

### User Profile
- `GET /api/users/profile` - Get user profile
- `PUT /api/users/profile` - Update user profile
- `POST /api/users/favorites/:songId` - Add to favorites
- `DELETE /api/users/favorites/:songId` - Remove from favorites

## 📋 Additional Documentation

- [AWS Setup Guide](AWS_SETUP_GUIDE.md) - Detailed AWS configuration
- [Deployment Guide](DEPLOYMENT_GUIDE.md) - Production deployment instructions
- [Security Guidelines](SECURITY.md) - Security best practices
- [Project Specifications](.kiro/specs/srujana-online-app/) - Detailed requirements and design

## 🔧 Development Scripts

```bash
# Setup and installation
yarn install:all          # Install all dependencies
./scripts/setup-project.sh   # Complete project setup

# Development
yarn dev                  # Start both frontend and backend
yarn dev:frontend         # Frontend only
yarn dev:backend          # Backend only

# Building
yarn build               # Build both frontend and backend
yarn build:frontend      # Frontend only
yarn build:backend       # Backend only

# Testing
yarn test               # Run all tests
yarn test:frontend      # Frontend tests
yarn test:backend       # Backend tests

# Code quality
yarn lint               # Lint all code
yarn lint:fix           # Fix linting issues
yarn format             # Format code with Prettier

# CDK Deployment (from cdk/ directory)
cd cdk
./scripts/deploy.sh          # Full CDK deployment
./scripts/deploy.sh validate # Validate configuration only
./scripts/deploy.sh diff     # Show infrastructure changes
./scripts/deploy.sh destroy  # Remove all AWS resources

# Build and Deploy Pipeline
./scripts/build-and-deploy.sh # Complete build and deployment
```

## 🐛 Troubleshooting

### Common Issues

1. **AWS S3 errors**: Run `yarn test:s3` to check configuration
2. **Database connection**: Verify AWS credentials and DynamoDB access
3. **Port conflicts**: Change PORT in backend `.env`
4. **CORS issues**: Check CORS_ORIGIN in backend `.env`

### Getting Help

- Check the [Issues](https://github.com/your-repo/issues) page
- Review documentation files
- Run diagnostic scripts: `cd backend && yarn test:api`

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Make your changes
4. Run tests and linting (`yarn test && yarn lint`)
5. Commit your changes (`git commit -m 'Add amazing feature'`)
6. Push to the branch (`git push origin feature/amazing-feature`)
7. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 🙏 Acknowledgments

- Dedicated to the preservation and promotion of Indian classical music through technology
- Built with modern web technologies for accessibility and performance
- Special thanks to the Srujana Sangeetha Samuha community

---

**Srujana Sangeetha Samuha** - Preserving musical heritage through digital innovation.

For support or questions, please open an issue or contact the development team.