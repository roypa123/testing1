import { prisma } from "../src/db.js";
import { hashPassword } from "../src/passwords.js";
import { shippingFeeFor } from "../src/shared.js";

// name, price in cents, stock
type Item = [string, number, number];

const catalog: { name: string; slug: string; items: Item[] }[] = [
  { name: "Electronics", slug: "electronics", items: [
    ["Wireless Headphones", 7999, 25], ["Bluetooth Speaker", 4550, 40], ["Smart Watch", 14900, 12],
    ["Mechanical Keyboard", 8900, 18], ["Wireless Mouse", 2499, 60], ["USB-C Hub", 3499, 0],
    ["4K Monitor", 32900, 7], ["Webcam HD", 5999, 22], ["Power Bank", 2999, 75], ["Phone Stand", 1299, 100],
  ] },
  { name: "Clothing", slug: "clothing", items: [
    ["Cotton T-Shirt", 1599, 120], ["Denim Jacket", 6999, 15], ["Running Shoes", 8999, 30],
    ["Wool Scarf", 2450, 0], ["Baseball Cap", 1499, 55], ["Hooded Sweatshirt", 4299, 38],
    ["Slim Fit Jeans", 4999, 44], ["Rain Coat", 7450, 9], ["Leather Belt", 2799, 33], ["Ankle Socks Pack", 999, 200],
  ] },
  { name: "Home & Kitchen", slug: "home-kitchen", items: [
    ["Coffee Maker", 5999, 20], ["Ceramic Mug Set", 2499, 48], ["Chef Knife", 3999, 26],
    ["Non-Stick Pan", 3450, 31], ["Desk Lamp", 2899, 0], ["Throw Blanket", 3199, 27],
    ["Electric Kettle", 3699, 19], ["Cutting Board", 1899, 62], ["Wall Clock", 2199, 14], ["Storage Basket", 1650, 41],
  ] },
  { name: "Books", slug: "books", items: [
    ["Learning React", 3999, 35], ["Flutter in Practice", 4299, 28], ["Clean Code Habits", 3499, 50],
    ["The Quiet Forest", 1299, 80], ["Cooking for Two", 2199, 17], ["World History Atlas", 5499, 6],
    ["Mystery at Midnight", 1099, 0], ["Beginner Guitar", 1899, 23], ["Space Explained", 2799, 34], ["Daily Mindfulness", 1399, 45],
  ] },
  { name: "Sports", slug: "sports", items: [
    ["Yoga Mat", 2499, 70], ["Dumbbell Set", 7999, 11], ["Tennis Racket", 9900, 13],
    ["Football", 1999, 58], ["Cycling Helmet", 4599, 21], ["Jump Rope", 899, 150],
    ["Water Bottle", 1499, 95], ["Resistance Bands", 1799, 0], ["Camping Tent", 12900, 8], ["Hiking Backpack", 8450, 16],
  ] },
];

const authors = ["Asha", "Ben", "Chen", "Diya", "Elena", "Farid", "Grace"];
const comments: Record<number, string[]> = {
  2: ["Not what I expected.", "Quality could be better."],
  3: ["It is okay for the price.", "Average, but it works."],
  4: ["Really good, small issues only.", "Happy with this purchase."],
  5: ["Excellent! Highly recommended.", "Perfect, I would buy it again."],
};

const DAY = 24 * 60 * 60 * 1000;
const start = Date.UTC(2026, 0, 1);

async function main() {
  // Start clean so the seed can be run again at any time. IDs restart at 1.
  await prisma.user.deleteMany(); // also deletes their carts, favourites and orders
  await prisma.review.deleteMany();
  await prisma.product.deleteMany();
  await prisma.category.deleteMany();
  await prisma.$executeRaw`DELETE FROM sqlite_sequence WHERE name IN ('Review', 'Product', 'Category', 'User', 'CartItem', 'Favourite', 'Order', 'OrderItem')`;

  for (const [name, email, role] of [
    ["Demo User", "demo@example.com", "customer"],
    ["Admin User", "admin@example.com", "admin"],
  ] as const) {
    await prisma.user.create({ data: { name, email, role, passwordHash: await hashPassword("password123") } });
  }

  let n = 0;
  for (const { name, slug, items } of catalog) {
    const category = await prisma.category.create({ data: { name, slug } });
    for (const [productName, priceCents, stock] of items) {
      n++;
      // Every 8th product has no reviews, so you can practise the empty state.
      const count = n % 8 === 0 ? 0 : 1 + ((n * 5) % 14);
      const reviews = Array.from({ length: count }, (_, i) => {
        const rating = 2 + ((n * 3 + i * i + i) % 4);
        return {
          author: authors[(n + i) % authors.length]!,
          rating,
          comment: comments[rating]![i % 2]!,
          createdAt: new Date(start + (n * 3 + i + 1) * DAY),
        };
      });
      const average = count ? reviews.reduce((sum, r) => sum + r.rating, 0) / count : 0;
      await prisma.product.create({
        data: {
          name: productName,
          description: `${productName} from our ${name} range. Carefully made, tested for everyday use and covered by a one-year guarantee.`,
          priceCents,
          stock,
          imageUrl: `https://picsum.photos/seed/shop-${n}/600/600`,
          rating: Math.round(average * 10) / 10,
          reviewCount: count,
          createdAt: new Date(start + n * 3 * DAY),
          categoryId: category.id,
          reviews: { create: reviews },
        },
      });
    }
  }
  // Give the demo user something to show on every screen. The order dates are in the past.
  const demo = await prisma.user.findUniqueOrThrow({ where: { email: "demo@example.com" } });
  await prisma.cartItem.createMany({
    data: [{ userId: demo.id, productId: 1, quantity: 1 }, { userId: demo.id, productId: 22, quantity: 2 }],
  });
  await prisma.favourite.createMany({ data: [3, 13, 31, 41].map((productId) => ({ userId: demo.id, productId })) });

  const orders: [string, [productId: number, quantity: number][]][] = [
    ["delivered", [[21, 1], [23, 1]]],
    ["cancelled", [[34, 1]]],
    ["shipped", [[13, 1], [20, 3]]],
    ["pending", [[47, 2]]],
  ];
  for (const [i, [status, lines]] of orders.entries()) {
    const items = [];
    for (const [productId, quantity] of lines) {
      const { name, imageUrl, priceCents } = await prisma.product.findUniqueOrThrow({ where: { id: productId } });
      items.push({ productId, name, imageUrl, priceCents, quantity });
    }
    const subtotalCents = items.reduce((sum, item) => sum + item.priceCents * item.quantity, 0);
    await prisma.order.create({
      data: {
        userId: demo.id, status, subtotalCents, shippingFeeCents: shippingFeeFor(subtotalCents),
        fullName: "Demo User", address: "12 Main Street", city: "Springfield", postalCode: "12345", phone: "+1 555-0100",
        createdAt: new Date(start + (200 + i * 20) * DAY),
        items: { create: items },
      },
    });
  }
  console.log(`Seeded ${catalog.length} categories, ${n} products, 2 users and ${orders.length} orders.`);
}

await main().finally(() => prisma.$disconnect());
