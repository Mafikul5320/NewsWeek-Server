const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const express = require('express');
const admin = require("firebase-admin");
const cors = require('cors');
const { default: Stripe } = require('stripe');
const app = express()
require('dotenv').config()
const port = process.env.PORT || 3000
app.use(express.json())
app.use(cors());
const stripe = require('stripe')(process.env.PAYMENT_KEY)
// const serviceAccount = require("./newsweek-pro-firebase-admin-key.json");
const decoded = Buffer.from(process.env.FIREBASE_SERVICE_KEY, 'base64').toString('utf8')
const serviceAccount = JSON.parse(decoded);

admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
});


const client = new MongoClient(process.env.MONGODB_URI, {
    serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
    }
});

async function run() {
    try {
        const database = client.db("NewsWeek")
        const ArticleCollection = database.collection("Article")
        const SubscriptionCollection = database.collection("Subscription")
        const PaymentHistoryCollection = database.collection("Payment-History")
        const UserCollection = database.collection("User")
        const publisherCollection = database.collection("Publishers")

        const VerifyToken = async (req, res, next) => {
            const authHeader = req.headers.authorization;
            if (!authHeader) {
                return res.status(401).send({ message: "unauthorize Access!" })
            };
            const token = authHeader.split(' ')[1];
            if (!token) {
                return res.status(401).send({ message: "unauthorize Access!" })
            }
            try {
                const docuded = await admin.auth().verifyIdToken(token);
                req.docuded = docuded;
                next();
            }
            catch (error) {
                return res.status(401).send({ message: "unauthorize Access!" })
            }

        };

        const VerifAdmin = async (req, res, next) => {
            const email = req.docuded.email;
            const query = { email };
            const user = await UserCollection.findOne(query);
            if (!user || user.role !== "admin") {
                return res.status(403).send({ message: "forbidden Access!" })
            }
            next()
        }

        app.post("/article", async (req, res) => {
            const data = req.body;
            try {
                const result = await ArticleCollection.insertOne(data);
                res.status(200).send(result)
            }
            catch {
                res.status(500).send("Failed to add article")
            }
        });
        app.patch("/article", async (req, res) => {
            const { title, categories, publisher, description, image, tag, date, id } = req.body;
            const update = {
                $set: {
                    title, categories, publisher, description, image, tag, date, id
                }
            };

            console.log(update)
            try {
                const result = await ArticleCollection.updateOne({ _id: new ObjectId(id) }, update);
                res.status(200).send(result)
            }
            catch {
                res.status(500).send("Failed to update")
            }
        });

        // app.get("/articles", async (req, res) => {
        //     const email = req.query.email;
        //     const id = req.query.id;
        //     console.log("params", id)
        //     const filter = { status: "approved" }
        //     try {
        //         if (filter) {
        //             const approveArticle = await ArticleCollection.find(filter).toArray();
        //             return res.status(200).send(approveArticle);
        //         }
        //         if (email) {
        //             const result = await ArticleCollection.find({ email: email }).toArray();
        //             return res.status(200).send(result);
        //         }
        //         if (id) {
        //             const result = await ArticleCollection.findOne({ _id: new ObjectId(id) });
        //             return res.status(200).send(result);
        //         } else {
        //             return res.status(400).send({ error: "Email query parameter is required" });
        //         }
        //     } catch (error) {
        //         res.status(500).send("Failed to find article");
        //     }
        // });
        app.get("/articles", async (req, res) => {
            const email = req.query.email;
            const id = req.query.id;
            // const status = req.query.status;
            const status = { status: "approved" }

            try {
                if (id) {
                    const result = await ArticleCollection.findOne({ _id: new ObjectId(id) });
                    return res.status(200).send(result);
                }

                if (email) {
                    const result = await ArticleCollection.find({ email: email }).toArray();
                    return res.status(200).send(result);
                }

                if (status) {
                    const result = await ArticleCollection.find({ status: "approved" }).toArray();
                    return res.status(200).send(result);
                }

                // Optional: fetch all articles if no query is given
                const result = await ArticleCollection.find().toArray();
                return res.status(200).send(result);

            } catch (error) {
                console.error("Error fetching article:", error);
                return res.status(500).send({ error: "Failed to find article" });
            }
        });

        app.get("/all-articles", async (req, res) => {

            try {
                const result = await ArticleCollection.find().toArray();
                return res.status(200).send(result);
            }
            catch (error) {
                res.status(500).send("Failed to find article");
            }
        });
        app.get("/subscription",VerifyToken, async (req, res) => {
            try {
                const result = await SubscriptionCollection.find().toArray();
                res.status(200).send(result)
            }
            catch {
                res.status(500).send("Failed to find subscription")
            }
        })
        app.get("/payment",VerifyToken, async (req, res) => {
            const id = req.query.id;
            const filter = { _id: new ObjectId(id) }
            try {
                const result = await SubscriptionCollection.findOne(filter)
                res.status(200).send(result)
            }
            catch {
                res.status(500).send("Failed to find subscription")
            }
        });

        app.post("/create-payment-intent", async (req, res) => {
            const { amount, email } = req.body;

            const premiumUpdate = {
                $set: {
                    user_status: "premium"
                }
            };

            try {
                const paymentIntent = await stripe.paymentIntents.create({
                    amount,
                    currency: 'usd',
                });

                // Check if paymentIntent was created
                if (paymentIntent) {
                    const user = await UserCollection.findOne({ email });
                    if (user) {
                        await UserCollection.updateOne({ email }, premiumUpdate);
                    }
                }

                // Always return clientSecret to client for payment processing
                res.status(200).json({
                    message: "Client secret generated successfully",
                    clientSecret: paymentIntent.client_secret
                });

            } catch (error) {
                console.error("Payment Intent Error:", error);
                res.status(500).json({ error: error.message });
            }
        });


        app.post("/create-payment-history", async (req, res) => {
            const data = req.body;
            try {
                const result = await PaymentHistoryCollection.insertOne(data);
                res.status(200).send(result)
            } catch (error) {
                res.status(500).json({ error: error.message });
            }
        });

        app.post("/user", async (req, res) => {
            const { email, displayName, photoURL, role, login_at, user_status } = req.body;
            const User = { email, displayName, photoURL, role, login_at, user_status };
            console.log(email, displayName, photoURL, role, login_at)
            try {
                const existingUser = await UserCollection.findOne({ email });
                console.log(existingUser)
                if (existingUser) {
                    return res.status(200).send({ message: "user already register", inserted: false });
                }
                const result = await UserCollection.insertOne(User);
                res.status(200).send(result)
            } catch (error) {
                res.status(500).json({ error: error.message });
            }
        });
        app.get("/users", VerifyToken, VerifAdmin, async (req, res) => {
            console.log(req.headers)
            try {
                const result = await UserCollection.find().toArray();
                res.status(200).send(result);
            } catch (error) {
                console.error("Error fetching users:", error);
                res.status(500).send("Failed to get users");
            }
        });
        app.get("/premium-user",VerifyToken, async (req, res) => {
            const email = req.query.email;
            console.log(email)
            try {
                const premiumUser = await UserCollection.findOne({ email })
                res.status(200).send(premiumUser);
            } catch (error) {
                console.error("Error fetching users:", error);
                res.status(500).send("Failed to get users");
            }
        });



        app.get("/publishers", async (req, res) => {
            try {
                const result = await publisherCollection.find().toArray();
                res.status(200).send(result);
            } catch (error) {
                console.error("Error fetching publishers:", error);
                res.status(500).send({ message: "Failed to fetch publishers" });
            }
        });

        app.get("/chart/publisher-percentage",VerifyToken,VerifAdmin, async (req, res) => {
            try {
                const pipeline = [
                    {
                        $group: {
                            _id: "$publisher",
                            count: { $sum: 1 }
                        }
                    },
                    {
                        $project: {
                            publisher: "$_id",
                            count: 1,
                            _id: 0
                        }
                    }
                ];

                const result = await ArticleCollection.aggregate(pipeline).toArray();

                // Format data for react-google-charts PieChart
                const formattedData = [['Publisher', 'Articles']];
                result.forEach(item => {
                    formattedData.push([item.publisher, item.count]);
                });

                res.send(formattedData);
            } catch (error) {
                res.status(500).send({ error: "Failed to load publisher article chart" });
            }
        });

        app.get("/chart/overview",VerifyToken,VerifAdmin, async (req, res) => {
            try {
                const totalUsers = await UserCollection.estimatedDocumentCount();
                const premiumUsers = await UserCollection.countDocuments({ user_status: "premium" });
                const totalArticles = await ArticleCollection.estimatedDocumentCount();

                res.send({
                    totalUsers,
                    premiumUsers,
                    totalArticles
                });
            } catch (error) {
                res.status(500).send({ error: "Failed to load dashboard data" });
            }
        });
        app.get("/api/dashboard/monthly-growth",VerifyToken,VerifAdmin, async (req, res) => {
            try {
                const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

                // Helper function to generate monthly data
                const getMonthlyCounts = async (collection, dateField) => {
                    const result = await collection.aggregate([
                        {
                            $group: {
                                _id: { $month: { $toDate: `$${dateField}` } },
                                count: { $sum: 1 },
                            },
                        },
                        { $sort: { "_id": 1 } }
                    ]).toArray();

                    const counts = new Array(12).fill(0);
                    result.forEach(item => {
                        counts[item._id - 1] = item.count;
                    });
                    return counts;
                };

                const userCounts = await getMonthlyCounts(UserCollection, "createdAt");
                const articleCounts = await getMonthlyCounts(ArticleCollection, "date");
                const viewCounts = await getMonthlyCounts(ArticleCollection, "date"); // assuming each article has 'views' field

                // For views, we need sum instead of count
                const views = await ArticleCollection.aggregate([
                    {
                        $group: {
                            _id: { $month: { $toDate: "$date" } },
                            totalViews: { $sum: "$views" },
                        }
                    },
                    { $sort: { "_id": 1 } }
                ]).toArray();
                const viewCountsFixed = new Array(12).fill(0);
                views.forEach(item => {
                    viewCountsFixed[item._id - 1] = item.totalViews;
                });

                // Final growth data like Google Chart format
                const growthData = [["Month", "Users", "Articles", "Views"]];
                for (let i = 0; i < 12; i++) {
                    growthData.push([
                        monthNames[i],
                        userCounts[i],
                        articleCounts[i],
                        viewCountsFixed[i],
                    ]);
                }

                res.send(growthData);
            } catch (error) {
                console.error("Monthly growth data error:", error);
                res.status(500).send({ error: "Failed to generate monthly growth data" });
            }
        });

        app.get('/users/role-check',VerifyToken, async (req, res) => {
            const email = req.query.email;

            if (!email) {
                return res.status(400).json({ message: 'Email is required' });
            }

            try {
                const user = await UserCollection.findOne({ email: email, role: 'admin' });

                if (!user) {
                    return res.status(404).json({ message: 'User not found or not a admin role' });
                }

                res.status(200).json(user);
            } catch (error) {
                console.error('Error checking admin role:', error);
                res.status(500).json({ message: 'Server error while checking admin role' });
            }
        });
        app.get('/users/premium-check',VerifyToken, async (req, res) => {
            const email = req.query.email;

            if (!email) {
                return res.status(400).json({ message: 'Email is required' });
            }

            try {
                const user = await UserCollection.findOne({
                    email: email,
                    user_status: "premium"
                });

                if (!user) {
                    return res.status(404).json({ message: 'This user is not premium user' });
                }

                res.status(200).json(user);
            } catch (error) {
                console.error('Error checking admin role:', error);
                res.status(500).json({ message: 'Server error while checking admin role' });
            }
        });








        app.patch("/user", async (req, res) => {
            const { displayName, photoURL, email } = req.body;
            const User = {
                $set: {
                    displayName,
                    photoURL
                }
            }
            console.log(email, displayName, photoURL)
            try {
                const filter = await UserCollection.findOne({ email });
                const result = await UserCollection.updateOne(filter, User);
                res.status(200).send(result)
            } catch (error) {
                console.log(error)
                res.status(500).json({ error: error.message });
            }
        });

        app.patch('/make-admin', async (req, res) => {
            const id = req.body
            console.log(id)
            try {
                const result = await UserCollection.updateOne(
                    { _id: new ObjectId(id) },
                    { $set: { role: "admin" } }
                );

                if (result.modifiedCount > 0) {
                    res.status(200).send({ message: "User promoted to admin successfully" });
                } else {
                    res.status(404).send({ message: "User not found or already admin" });
                }
            } catch (error) {
                console.log(error)
                console.error("Failed to make admin:", error);
                res.status(500).send({ error: "Internal Server Error" });
            }
        })

        app.delete('/articles/:id', async (req, res) => {
            const articleId = req.params.id;

            try {
                const query = { _id: new ObjectId(articleId) };
                const result = await ArticleCollection.deleteOne(query);

                if (result.deletedCount === 1) {
                    res.status(200).send({ message: 'Article deleted successfully' });
                } else {
                    res.status(404).send({ message: 'Article not found' });
                }
            } catch (error) {
                console.error('Error deleting article:', error);
                res.status(500).send({ error: error.message });
            }
        });

        app.post("/publisher", async (req, res) => {
            const { name, logo, description } = req.body;
            console.log(name, logo, description)
            try {

                if (!name || !logo || !description) {
                    return res.status(400).json({ message: "Name and logo are required" });
                }
                const newPublisher = {
                    name,
                    logo,
                    description,
                    createdAt: new Date()
                };

                const result = await publisherCollection.insertOne(newPublisher);
                res.status(201).json({ message: "Publisher added successfully", insertedId: result.insertedId });
            } catch (err) {
                res.status(500).json({ error: "Internal server error", details: err.message });
            }
        });

        app.patch("/article-approve", async (req, res) => {
            try {
                const articleId = req.body.id;

                const filter = { _id: new ObjectId(articleId) };
                const updateDoc = {
                    $set: {
                        status: "approved", // Set status to approved
                    },
                };

                const result = await ArticleCollection.updateOne(filter, updateDoc);
                res.send(result);
            } catch (error) {
                console.error("Error approving article:", error);
                res.status(500).send({ message: "Internal Server Error" });
            }
        });

        app.patch("/article-decline", async (req, res) => {
            try {
                const articleId = req.body.id;

                const filter = { _id: new ObjectId(articleId) };
                const updateDoc = {
                    $set: {
                        status: "decline", // Set status to approved
                    },
                };

                const result = await ArticleCollection.updateOne(filter, updateDoc);
                res.send(result);
            } catch (error) {
                console.error("Error decline article:", error);
                res.status(500).send({ message: "Internal Server Error" });
            }
        });

        app.patch("/article-Premium", async (req, res) => {
            try {
                const articleId = req.body.id;

                const filter = { _id: new ObjectId(articleId) };
                const updateDoc = {
                    $set: {
                        plan: "Premium",
                    },
                };

                const result = await ArticleCollection.updateOne(filter, updateDoc);
                res.send(result);
            } catch (error) {
                console.error("Error Premium article:", error);
                res.status(500).send({ message: "Internal Server Error" });
            }
        });

        app.get('/premium-articles',VerifyToken, async (req, res) => {
            try {
                const premiumArticles = await ArticleCollection.find({ plan: "Premium" }).toArray();

                res.status(200).json(premiumArticles);
            } catch (error) {
                console.error("Error fetching premium articles:", error);
                res.status(500).json({ message: "Internal server error" });
            }
        });

        app.get("/publisher-details",VerifyToken, async (req, res) => {
            const name = req.query.name?.trim();
            console.log(name)
            try {
                const result = await publisherCollection.findOne({ name: name });
                res.send(result);
                // console.log(result)
            } catch (error) {
                console.log(error)
                res.status(500).json({ message: "Internal server error" });
            }
        });
        app.patch("/articles/view-count/:id", async (req, res) => {
            const { id } = req.params;
            try {
                const result = await ArticleCollection.updateOne(
                    { _id: new ObjectId(id) },
                    { $inc: { view: 1 } }
                );
                res.send(result);
            } catch (error) {
                res.status(500).json({ message: "Failed to update view count" });
            }
        });

        app.get('/articles/trending',VerifyToken, async (req, res) => {
            try {
                const trendingArticles = await ArticleCollection.find()
                    .sort({ view: -1 })
                    .limit(6)
                    .toArray();
                res.send(trendingArticles);
            } catch (error) {
                res.status(500).send({ message: 'Failed to load trending articles' });
            }
        });

        app.get('/articles/search',VerifyToken, async (req, res) => {
            const { title, publisher, tag } = req.query;

            const query = {};


            if (title) {
                query.title = { $regex: title, $options: 'i' };
            }


            if (publisher) {
                query.publisher = publisher;
            }

            if (tag) {
                query.tag = tag;
            }

            try {
                const results = await ArticleCollection.find(query).toArray();
                res.send(results);
            } catch (error) {
                res.status(500).send({ message: 'Error searching articles' });
            }
        });


        // await client.db("admin").command({ ping: 1 });
        // console.log("Pinged your deployment. You successfully connected to MongoDB!");
    } finally {

    }
}
run().catch(console.dir);

app.get('/', (req, res) => {
    res.send('NewsWeek  is C o o k i n g')
})


app.listen(port, () => {
    console.log(`Example app listening on port ${port}`)
})
