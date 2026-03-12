import { StackTemplate } from '../types'

export const stacks: StackTemplate[] = [
  // ─── WordPress + MySQL ───────────────────────────────────────────────────────
  {
    id: 'wordpress-stack',
    name: 'WordPress + MySQL',
    description: 'Blog/CMS WordPress avec sa base de données MySQL, prêt à l\'emploi',
    icon: '📝',
    stackVars: [
      { key: 'DB_NAME',     description: 'Nom de la base de données', required: true,  defaultValue: 'wordpress' },
      { key: 'DB_USER',     description: 'Utilisateur MySQL',          required: true,  defaultValue: 'wp' },
      { key: 'DB_PASSWORD', description: 'Mot de passe MySQL',         required: true,  secret: true },
      { key: 'WP_PORT',     description: 'Port HTTP WordPress (hôte)', required: true,  defaultValue: '8090' },
    ],
    services: [
      {
        role: 'mysql',
        image: 'mysql:8',
        ports: [],
        volumes: [{ container: '/var/lib/mysql', description: 'Données MySQL' }],
        env: [
          { key: 'MYSQL_ROOT_PASSWORD', stackVar: 'DB_PASSWORD' },
          { key: 'MYSQL_DATABASE',      stackVar: 'DB_NAME' },
          { key: 'MYSQL_USER',          stackVar: 'DB_USER' },
          { key: 'MYSQL_PASSWORD',      stackVar: 'DB_PASSWORD' },
        ],
      },
      {
        role: 'wordpress',
        image: 'wordpress:latest',
        ports: [{ container: 80, host: 8090, hostVar: 'WP_PORT', protocol: 'tcp' }],
        volumes: [{ container: '/var/www/html', description: 'Fichiers WordPress' }],
        env: [
          { key: 'WORDPRESS_DB_HOST',     serviceRef: 'mysql', serviceRefSuffix: ':3306' },
          { key: 'WORDPRESS_DB_USER',     stackVar: 'DB_USER' },
          { key: 'WORDPRESS_DB_PASSWORD', stackVar: 'DB_PASSWORD' },
          { key: 'WORDPRESS_DB_NAME',     stackVar: 'DB_NAME' },
        ],
      },
    ],
  },

  // ─── Spring Boot + PostgreSQL ─────────────────────────────────────────────────
  {
    id: 'spring-boot-postgres',
    name: 'Spring Boot + PostgreSQL',
    description: 'API Spring Boot branchée sur une base PostgreSQL, réseau partagé automatique',
    icon: '🍃',
    stackVars: [
      { key: 'APP_IMAGE',   description: 'Image Docker de votre API (ex: mon-api:latest)', required: true },
      { key: 'APP_PORT',    description: 'Port HTTP exposé sur l\'hôte',                  required: true, defaultValue: '8080' },
      { key: 'DB_NAME',     description: 'Nom de la base PostgreSQL',                     required: true, defaultValue: 'appdb' },
      { key: 'DB_USER',     description: 'Utilisateur PostgreSQL',                        required: true, defaultValue: 'app' },
      { key: 'DB_PASSWORD', description: 'Mot de passe PostgreSQL',                       required: true, secret: true },
      { key: 'JAVA_OPTS',   description: 'Options JVM',                                   required: false, defaultValue: '-Xmx512m -Xms256m' },
      { key: 'SPRING_PROFILES_ACTIVE', description: 'Profil Spring actif',                required: false, defaultValue: 'prod' },
    ],
    services: [
      {
        role: 'db',
        image: 'postgres:17-alpine',
        ports: [],
        volumes: [{ container: '/var/lib/postgresql/data', description: 'Données PostgreSQL' }],
        env: [
          { key: 'POSTGRES_DB',       stackVar: 'DB_NAME' },
          { key: 'POSTGRES_USER',     stackVar: 'DB_USER' },
          { key: 'POSTGRES_PASSWORD', stackVar: 'DB_PASSWORD' },
        ],
      },
      {
        role: 'app',
        image: '',
        imageVar: 'APP_IMAGE',
        ports: [{ container: 8080, host: 8080, hostVar: 'APP_PORT', protocol: 'tcp' }],
        volumes: [],
        env: [
          { key: 'SPRING_PROFILES_ACTIVE',    stackVar: 'SPRING_PROFILES_ACTIVE' },
          { key: 'JAVA_OPTS',                 stackVar: 'JAVA_OPTS' },
          { key: 'SPRING_DATASOURCE_URL',     serviceRef: 'db', serviceRefPrefix: 'jdbc:postgresql://', serviceRefSuffix: ':5432/', serviceRefVar: 'DB_NAME' },
          { key: 'SPRING_DATASOURCE_USERNAME', stackVar: 'DB_USER' },
          { key: 'SPRING_DATASOURCE_PASSWORD', stackVar: 'DB_PASSWORD' },
        ],
      },
    ],
  },

  // ─── Ghost + MySQL ───────────────────────────────────────────────────────────
  {
    id: 'ghost-stack',
    name: 'Ghost + MySQL',
    description: 'Blog Ghost moderne et rapide avec base de données MySQL',
    icon: '👻',
    stackVars: [
      { key: 'DB_PASSWORD', description: 'Mot de passe root MySQL',            required: true, secret: true },
      { key: 'GHOST_URL',   description: 'URL publique du blog',               required: true, defaultValue: 'http://localhost:2368' },
      { key: 'GHOST_PORT',  description: 'Port HTTP accessible sur l\'hôte',   required: true, defaultValue: '2368' },
    ],
    services: [
      {
        role: 'mysql',
        image: 'mysql:8',
        ports: [],
        volumes: [{ container: '/var/lib/mysql', description: 'Données MySQL' }],
        env: [
          { key: 'MYSQL_ROOT_PASSWORD', stackVar: 'DB_PASSWORD' },
          { key: 'MYSQL_DATABASE',      literal: 'ghost' },
        ],
      },
      {
        role: 'ghost',
        image: 'ghost:latest',
        ports: [{ container: 2368, host: 2368, hostVar: 'GHOST_PORT', protocol: 'tcp' }],
        volumes: [{ container: '/var/lib/ghost/content', description: 'Contenu Ghost' }],
        env: [
          { key: 'database__client',                 literal: 'mysql' },
          { key: 'database__connection__host',       serviceRef: 'mysql' },
          { key: 'database__connection__user',       literal: 'root' },
          { key: 'database__connection__password',   stackVar: 'DB_PASSWORD' },
          { key: 'database__connection__database',   literal: 'ghost' },
          { key: 'url',                              stackVar: 'GHOST_URL' },
        ],
      },
    ],
  },

  // ─── Nextcloud + MariaDB + Redis ─────────────────────────────────────────────
  {
    id: 'nextcloud-stack',
    name: 'Nextcloud + MariaDB + Redis',
    description: 'Cloud personnel complet avec base MariaDB et cache Redis',
    icon: '☁️',
    stackVars: [
      { key: 'DB_PASSWORD',     description: 'Mot de passe base de données',   required: true, secret: true },
      { key: 'DB_NAME',         description: 'Nom de la base',                 required: true, defaultValue: 'nextcloud' },
      { key: 'DB_USER',         description: 'Utilisateur DB',                 required: true, defaultValue: 'nextcloud' },
      { key: 'ADMIN_USER',      description: 'Utilisateur admin Nextcloud',    required: true, defaultValue: 'admin' },
      { key: 'ADMIN_PASSWORD',  description: 'Mot de passe admin',             required: true, secret: true },
      { key: 'NC_PORT',         description: 'Port HTTP Nextcloud (hôte)',     required: true, defaultValue: '8091' },
    ],
    services: [
      {
        role: 'db',
        image: 'mariadb:10.11',
        ports: [],
        volumes: [{ container: '/var/lib/mysql', description: 'Données MariaDB' }],
        cmd: ['--transaction-isolation=READ-COMMITTED', '--log-bin=binlog', '--binlog-format=ROW'],
        env: [
          { key: 'MYSQL_ROOT_PASSWORD', stackVar: 'DB_PASSWORD' },
          { key: 'MYSQL_DATABASE',      stackVar: 'DB_NAME' },
          { key: 'MYSQL_USER',          stackVar: 'DB_USER' },
          { key: 'MYSQL_PASSWORD',      stackVar: 'DB_PASSWORD' },
        ],
      },
      {
        role: 'redis',
        image: 'redis:7-alpine',
        ports: [],
        volumes: [],
        cmd: ['redis-server', '--appendonly', 'yes'],
        env: [],
      },
      {
        role: 'app',
        image: 'nextcloud:latest',
        ports: [{ container: 80, host: 8091, hostVar: 'NC_PORT', protocol: 'tcp' }],
        volumes: [{ container: '/var/www/html', description: 'Données Nextcloud' }],
        env: [
          { key: 'MYSQL_HOST',                serviceRef: 'db' },
          { key: 'MYSQL_DATABASE',            stackVar: 'DB_NAME' },
          { key: 'MYSQL_USER',                stackVar: 'DB_USER' },
          { key: 'MYSQL_PASSWORD',            stackVar: 'DB_PASSWORD' },
          { key: 'REDIS_HOST',                serviceRef: 'redis' },
          { key: 'NEXTCLOUD_ADMIN_USER',      stackVar: 'ADMIN_USER' },
          { key: 'NEXTCLOUD_ADMIN_PASSWORD',  stackVar: 'ADMIN_PASSWORD' },
        ],
      },
    ],
  },

  // ─── LAMP (Apache + MySQL + PHP) ─────────────────────────────────────────────
  {
    id: 'lamp-stack',
    name: 'LAMP (PHP + Apache + MySQL)',
    description: 'Stack classique PHP/Apache avec base MySQL et phpMyAdmin',
    icon: '💡',
    stackVars: [
      { key: 'DB_ROOT_PASSWORD', description: 'Mot de passe root MySQL',     required: true,  secret: true },
      { key: 'DB_NAME',          description: 'Nom de la base de données',   required: true,  defaultValue: 'myapp' },
      { key: 'APP_PORT',         description: 'Port de l\'application web',  required: true,  defaultValue: '8092' },
      { key: 'PMA_PORT',         description: 'Port phpMyAdmin',             required: true,  defaultValue: '8093' },
    ],
    services: [
      {
        role: 'mysql',
        image: 'mysql:8',
        ports: [],
        volumes: [{ container: '/var/lib/mysql', description: 'Données MySQL' }],
        env: [
          { key: 'MYSQL_ROOT_PASSWORD', stackVar: 'DB_ROOT_PASSWORD' },
          { key: 'MYSQL_DATABASE',      stackVar: 'DB_NAME' },
        ],
      },
      {
        role: 'php',
        image: 'php:8.3-apache',
        ports: [{ container: 80, host: 8092, hostVar: 'APP_PORT', protocol: 'tcp' }],
        volumes: [{ container: '/var/www/html', description: 'Code source PHP' }],
        env: [
          { key: 'MYSQL_HOST', serviceRef: 'mysql' },
          { key: 'MYSQL_DB',   stackVar: 'DB_NAME' },
        ],
      },
      {
        role: 'phpmyadmin',
        image: 'phpmyadmin:latest',
        ports: [{ container: 80, host: 8093, hostVar: 'PMA_PORT', protocol: 'tcp' }],
        volumes: [],
        env: [
          { key: 'PMA_HOST',          serviceRef: 'mysql' },
          { key: 'MYSQL_ROOT_PASSWORD', stackVar: 'DB_ROOT_PASSWORD' },
        ],
      },
    ],
  },
]
