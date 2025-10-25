import React from 'react'
import { Link } from 'react-router-dom'
import { Music, Heart, Users, Headphones } from 'lucide-react'
import Card from '../components/UI/Card'
import Grid from '../components/UI/Grid'
import Button from '../components/UI/Button'

const HomePage: React.FC = () => {
  const features = [
    {
      icon: Music,
      title: 'Rich Music Library',
      description:
        'Access classical, folk, and devotional music with lyrics and audio',
    },
    {
      icon: Heart,
      title: 'Personal Favorites',
      description:
        'Save your favorite songs and create your personalized learning playlist',
    },
    {
      icon: Users,
      title: 'Community Learning',
      description:
        "Learn from Srujana Sangeetha Samuha's curated music collection",
    },
    {
      icon: Headphones,
      title: 'Mobile Optimized',
      description:
        'Learn music anywhere with our mobile-first responsive design',
    },
  ]

  return (
    <div className="space-y-12">
      {/* Hero Section */}
      <section className="text-center py-12">
        <h1 className="text-4xl md:text-6xl font-bold text-gray-900 mb-6">
          Welcome to <span className="text-primary-600">Srujana Online</span>
        </h1>
        <p className="text-xl text-gray-600 mb-8 max-w-3xl mx-auto">
          Your simplified digital music learning platform for classical, folk,
          and devotional music education
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <Link to="/songs">
            <Button size="lg" className="px-8">
              Explore Music Library
            </Button>
          </Link>
          <Link to="/register">
            <Button variant="outline" size="lg" className="px-8">
              Get Started
            </Button>
          </Link>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-12">
        <h2 className="text-3xl font-bold text-center text-gray-900 mb-12">
          Why Choose Srujana Online?
        </h2>
        <Grid cols={{ default: 1, md: 2, lg: 4 }} gap="lg">
          {features.map((feature, index) => (
            <Card key={index} className="text-center" hover>
              <div className="bg-primary-100 rounded-full w-16 h-16 flex items-center justify-center mx-auto mb-4">
                <feature.icon className="h-8 w-8 text-primary-600" />
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-2">
                {feature.title}
              </h3>
              <p className="text-gray-600">{feature.description}</p>
            </Card>
          ))}
        </Grid>
      </section>

      {/* Categories Section */}
      <Card className="py-12">
        <h2 className="text-3xl font-bold text-center text-gray-900 mb-12">
          Music Categories
        </h2>
        <Grid cols={{ default: 1, md: 3 }} gap="lg">
          {['Classical', 'Folk', 'Devotional'].map(category => (
            <Link
              key={category}
              to={`/songs?category=${category}`}
              className="group block p-6 text-center hover:bg-gray-50 rounded-lg transition-colors"
            >
              <div className="bg-gradient-to-br from-primary-500 to-primary-600 rounded-full w-20 h-20 flex items-center justify-center mx-auto mb-4 group-hover:scale-105 transition-transform">
                <Music className="h-10 w-10 text-white" />
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-2">
                {category}
              </h3>
              <p className="text-gray-600">
                Explore {category.toLowerCase()} music collection
              </p>
            </Link>
          ))}
        </Grid>
      </Card>

      {/* CTA Section */}
      <Card className="text-center py-12 bg-primary-50 border-primary-200">
        <h2 className="text-3xl font-bold text-gray-900 mb-4">
          Ready to Start Learning?
        </h2>
        <p className="text-lg text-gray-600 mb-8">
          Join our community and begin your musical journey today
        </p>
        <Link to="/register">
          <Button size="lg" className="px-8">
            Create Your Account
          </Button>
        </Link>
      </Card>
    </div>
  )
}

export default HomePage
